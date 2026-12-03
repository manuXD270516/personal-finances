import { dec, type Decimal } from '@pf/shared-kernel';

/** Evaluación de un periodo para una serie y una cantidad de periodos hacia adelante. */
export interface EvaluatedPeriod {
  readonly period: string;
  readonly prediction: string;
  readonly actual: string;
  readonly inInterval80: boolean;
  /** Valor del pronóstico ingenuo de un periodo (el real del periodo anterior); `null` si no hay. */
  readonly naiveValue: string | null;
}

export interface AccuracyIndicators {
  /** Error absoluto medio, a la escala de la moneda (HALF_EVEN); `null` sin periodos. */
  readonly mae: string | null;
  /** Porcentaje de reales dentro del intervalo del 80 %, con 2 decimales; `null` sin periodos. */
  readonly coverage80: string | null;
  /** Promedio de esperado − real (positivo si sobreestima), a la escala de la moneda; `null` sin periodos. */
  readonly bias: string | null;
  /** MAE ÷ MAE del ingenuo de la ventana, 4 decimales; `null` si no hay ingenuo o su MAE es cero. */
  readonly mase: string | null;
  readonly periods: number;
  /** MASE por periodo > umbral en cada uno de los 3 últimos periodos evaluados (con menos de 3, nunca). */
  readonly degraded: boolean;
}

export interface AggregateOptions {
  readonly scale: number;
  /** Cantidad de periodos de la ventana (por omisión 12). */
  readonly window?: number;
  /** Umbral de pérdida de precisión (por omisión 1.2). */
  readonly degradedMase?: string;
}

export const DEFAULT_ACCURACY_WINDOW = 12;
export const DEFAULT_DEGRADED_MASE = '1.2';
const DEGRADED_PERIODS = 3;

const mean = (values: readonly Decimal[]): Decimal =>
  values.reduce((a, v) => a.plus(v), dec('0')).div(values.length);

/**
 * `AccuracyAggregator` (openspec add-forecast-accuracy, decisión 4; D439, D441). Puro: indicadores sobre los últimos
 * `window` periodos evaluados de UNA serie y UNA cantidad de periodos hacia adelante. El MASE compara el MAE con el del
 * pronóstico ingenuo de un periodo sobre los mismos periodos de la ventana.
 */
export const AccuracyAggregator = {
  aggregate(rows: readonly EvaluatedPeriod[], options: AggregateOptions): AccuracyIndicators {
    const { scale } = options;
    const window = options.window ?? DEFAULT_ACCURACY_WINDOW;
    const threshold = dec(options.degradedMase ?? DEFAULT_DEGRADED_MASE);
    const recent = [...rows]
      .sort((a, b) => (a.period < b.period ? 1 : a.period > b.period ? -1 : 0))
      .slice(0, window);
    if (recent.length === 0) {
      return { mae: null, coverage80: null, bias: null, mase: null, periods: 0, degraded: false };
    }
    const abs = recent.map((r) => dec(r.actual).minus(dec(r.prediction)).abs());
    const mae = mean(abs);
    const bias = mean(recent.map((r) => dec(r.prediction).minus(dec(r.actual))));
    const inside = recent.filter((r) => r.inInterval80).length;
    const coverage = dec(String(inside)).times(100).div(recent.length);

    const withNaive = recent.filter((r) => r.naiveValue !== null);
    let naiveMae: Decimal | null = null;
    let mase: string | null = null;
    if (withNaive.length > 0) {
      naiveMae = mean(
        withNaive.map((r) =>
          dec(r.actual)
            .minus(dec(r.naiveValue as string))
            .abs(),
        ),
      );
      if (naiveMae.isZero()) {
        naiveMae = null;
      } else {
        const modelMae = mean(withNaive.map((r) => dec(r.actual).minus(dec(r.prediction)).abs()));
        mase = modelMae.div(naiveMae).toFixed(4);
      }
    }

    let degraded = false;
    if (naiveMae !== null && recent.length >= DEGRADED_PERIODS) {
      const base = naiveMae;
      degraded = recent
        .slice(0, DEGRADED_PERIODS)
        .every((r) => dec(r.actual).minus(dec(r.prediction)).abs().div(base).gt(threshold));
    }
    return {
      mae: mae.toFixed(scale),
      coverage80: coverage.toFixed(2),
      bias: bias.toFixed(scale),
      mase,
      periods: recent.length,
      degraded,
    };
  },
} as const;
