/**
 * Contrato público de FORECAST (openspec add-ml-forecasting-service). Los demás contextos (REPORTING en el change 66)
 * leen el pronóstico vigente solo por aquí (ARCHITECTURE §2).
 */

/** Trabajo periódico diario: crea las corridas programadas y purga según la retención. */
export const FORECAST_SCHEDULE_JOB = 'forecasting.schedule';
/** Ejecutor: procesa UNA corrida por pasada dentro de la reserva de trabajos periódicos del worker (D249). */
export const FORECAST_RUNNER_JOB = 'forecasting.runner';
export const FORECAST_GENERATED_EVENT = { type: 'forecast.ForecastGenerated', version: 1 } as const;

export type ForecastRunStatusDto =
  'REQUESTED' | 'RUNNING' | 'COMPLETED' | 'INSUFFICIENT_DATA' | 'FAILED' | 'SUPERSEDED';
export type ForecastFailureReasonDto =
  'SERVICE_UNAVAILABLE' | 'SERVICE_REJECTED' | 'TIMEOUT' | 'INVALID_OUTPUT';
export type ForecastScopeDto =
  | 'TOTAL_EXPENSE'
  | 'CATEGORY_GROUP'
  | 'CATEGORY'
  | 'OTHER_CATEGORIES'
  | 'TOTAL_INCOME'
  /** Gasto variable pagado desde cuentas líquidas de UNA moneda, en esa moneda (`currency` de la serie). */
  | 'LIQUID_VARIABLE_OUTFLOW';
export type ForecastReadinessDto = 'MODEL' | 'SIMPLE' | 'INSUFFICIENT';

export interface MoneyDto {
  readonly amount: string;
  readonly currency: string;
}

export interface ForecastRunSummaryDto {
  readonly id: string;
  readonly trigger: 'MANUAL' | 'SCHEDULED';
  readonly status: ForecastRunStatusDto;
  readonly requestedAt: string;
  readonly requestedBy: string | null;
  readonly completedAt: string | null;
  readonly asOfPeriod: string | null;
  readonly attempts: number;
  readonly failureReason: ForecastFailureReasonDto | null;
  readonly seriesCount: {
    readonly published: number;
    readonly insufficient: number;
    readonly invalid: number;
  };
}

export type ForecastSelectedByDto = 'BACKTEST' | 'BASELINE_FALLBACK' | 'SIMPLE';
export type ForecastConfidenceDto = 'LOW' | 'MEDIUM' | 'HIGH';
export type ForecastDriverTypeDto =
  'HISTORICAL_AVERAGE' | 'SEASONALITY' | 'TREND_AND_LEVEL' | 'OUTLIERS' | 'KNOWN_RECURRING';

/** Motivo del pronóstico de un punto (add-expense-forecasts, decisión 8): sobre la parte variable. */
export interface ForecastDriverDto {
  readonly type: ForecastDriverTypeDto;
  readonly value: MoneyDto | null;
  readonly effect: MoneyDto | null;
  readonly periods: readonly string[];
  readonly refCount: number;
}

/** Descomposición del punto: conocidos (deterministas) + variable predicho (decisión 1). */
export interface ForecastPointComponentsDto {
  readonly knownFuture: MoneyDto;
  readonly predictedVariable: MoneyDto;
  readonly predictedVariableInterval80: { readonly lower: MoneyDto; readonly upper: MoneyDto };
  readonly knownWithoutAmountCount: number;
}

export interface ForecastKnownItemDto {
  readonly date: string;
  readonly label: string;
  readonly kind: 'EXPENSE' | 'INCOME' | 'LOAN_INTEREST';
  readonly amountType: string;
  readonly amount: MoneyDto | null;
  readonly originalAmount: MoneyDto | null;
  readonly managedBy: string | null;
  readonly sourceRef: { readonly context: 'COMMITMENTS' | 'DEBT'; readonly id: string };
}

export interface ForecastKnownItemsDto {
  readonly items: readonly ForecastKnownItemDto[];
}

export interface ForecastPointDto {
  readonly period: string;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly monthsAhead: number;
  readonly prediction: MoneyDto;
  readonly interval80: { readonly lower: MoneyDto; readonly upper: MoneyDto };
  readonly interval95: { readonly lower: MoneyDto; readonly upper: MoneyDto };
  readonly baseline: { readonly method: string; readonly n: number | null; readonly value: MoneyDto };
  /** `null` en las corridas anteriores a add-expense-forecasts. */
  readonly components: ForecastPointComponentsDto | null;
  readonly drivers: readonly ForecastDriverDto[] | null;
  /** Solo en el gasto total y solo si supera `FORECASTING_COHERENCE_GAP_RATIO`: total − Σ categorías del periodo. */
  readonly coherenceGap: MoneyDto | null;
}

export interface ForecastSeriesSummaryDto {
  readonly scope: ForecastScopeDto;
  readonly scopeRef: string | null;
  readonly name: string;
  readonly readiness: ForecastReadinessDto;
  readonly readinessReasons: readonly {
    readonly code: string;
    readonly missingForSimple: number | null;
    readonly missingForModel: number | null;
  }[];
  readonly historyFrom: string | null;
  readonly historyTo: string | null;
  readonly historyPeriods: number;
  readonly groupedCategoryIds: readonly string[];
}

export interface ForecastSeriesDto extends ForecastSeriesSummaryDto {
  readonly currency: string;
  readonly model: {
    readonly name: string;
    readonly version: string;
    readonly selectedBy: ForecastSelectedByDto | null;
    /** Decimal con 4 decimales. */
    readonly mase: string | null;
    readonly baselineMase: string | null;
  } | null;
  readonly confidence: ForecastConfidenceDto | null;
  readonly points: readonly ForecastPointDto[];
  /** Precisión a 1 periodo sobre los últimos 12 periodos evaluados; `null` si aún no hay evaluaciones (add-forecast-accuracy). */
  readonly accuracy?: ForecastSeriesAccuracyDto | null;
}

export interface ForecastRunDto extends ForecastRunSummaryDto {
  readonly datasetSnapshotId: string | null;
  readonly serviceVersion: string | null;
  readonly reportingCurrency: string;
  readonly series: readonly ForecastSeriesSummaryDto[];
}

export interface LatestForecastDto {
  readonly status: 'AVAILABLE' | 'NONE' | 'DISABLED';
  /** `true` si el pronóstico tiene más de 35 días o si la última corrida posterior falló. */
  readonly stale: boolean;
  readonly lastAttempt: {
    readonly status: ForecastRunStatusDto;
    readonly at: string;
    readonly failureReason: ForecastFailureReasonDto | null;
  } | null;
  readonly run: ForecastRunSummaryDto | null;
  readonly reportingCurrency: string;
  readonly generatedAt: string | null;
  readonly series: readonly ForecastSeriesDto[];
  readonly disclaimerKey: string;
  /** Conversión de los conocidos en otra moneda con la tasa de hoy (`null` si no hubo ninguno). */
  readonly meta: {
    readonly conversion: { readonly rateDate: string; readonly ratesUsed: readonly unknown[] } | null;
  };
}

/**
 * Query pública (para el change 66, REPORTING): el pronóstico vigente del workspace por series y horizonte. Sin `scopes`
 * devuelve las series de siempre (no incluye `LIQUID_VARIABLE_OUTFLOW`: hay que pedirla); cada serie informa su `currency`.
 */
export interface LatestForecastQuery {
  getLatest(input: {
    readonly workspaceId: string;
    readonly scopes?: readonly ForecastScopeDto[];
    readonly scopeRef?: string;
    readonly horizon?: 1 | 3 | 6 | 12;
  }): Promise<LatestForecastDto>;
}

export const LATEST_FORECAST_QUERY = Symbol.for('pf.forecasting.LatestForecastQuery');

export interface LiquidVariableSpendDto {
  readonly currency: string;
  /** Decimal a la escala de la moneda. */
  readonly amount: string;
}

/**
 * Gasto variable ya hecho desde cuentas líquidas (add-predicted-cash-flow-band): el mismo criterio que la historia de la
 * serie `LIQUID_VARIABLE_OUTFLOW`, por moneda y sin conversión, entre `from` y `to` (inclusive). Lo usa REPORTING para
 * saber cuánto falta del gasto predicho del periodo en curso. En la unidad de trabajo del llamador si existe.
 */
export interface LiquidVariableSpendQuery {
  spentBetween(input: {
    readonly workspaceId: string;
    readonly from: string;
    readonly to: string;
  }): Promise<readonly LiquidVariableSpendDto[]>;
}

export const LIQUID_VARIABLE_SPEND_QUERY = Symbol.for('pf.forecasting.LiquidVariableSpendQuery');

/**
 * Allow-list de redacción de la auditoría (add-audit-trail): la solicitud manual de la corrida (sin montos). Los valores
 * compuestos viajan como texto JSON.
 */
export const FORECASTING_AUDIT_POLICY = {
  ForecastRun: {
    trigger: 'plain',
    status: 'plain',
    requestedBy: 'plain',
    attempts: 'plain',
    failureReason: 'plain',
    asOfPeriod: 'plain',
  },
  // add-spending-anomaly-detection: descarte y restauración de un gasto atípico (sin montos).
  SpendingAnomaly: {
    status: 'plain',
    dismissReason: 'plain',
  },
} as const;

export const FORECAST_DISCLAIMER_KEY = 'forecast.disclaimer';

// ───────────────────────────────────────────── add-spending-anomaly-detection

/** Nombre del comando de evaluación contra las etiquetas del Large Seed (`pnpm forecast:anomalies:backtest`). */
export const FORECAST_ANOMALY_BACKTEST = 'forecast:anomalies:backtest';

/** Métricas de la detección (docs/18): sin montos ni identificadores de transacciones en las etiquetas. */
export const ANOMALY_METRICS = {
  evaluated: 'forecast_anomaly_evaluated_total',
  notRated: 'forecast_anomaly_not_rated_total',
  flagged: 'forecast_anomaly_flagged_total',
  decided: 'forecast_anomaly_decided_total',
  passDuration: 'forecast_anomaly_pass_duration_seconds',
} as const;

export type SpendingAnomalyReasonKindDto =
  'CATEGORY_OUTLIER' | 'COUNTERPARTY_OUTLIER' | 'NEW_COUNTERPARTY_HIGH_AMOUNT';
export type SpendingAnomalyStatusDto = 'OPEN' | 'DISMISSED';
export type SpendingAnomalyDismissReasonDto = 'EXPECTED_ONE_OFF' | 'NOT_UNUSUAL' | 'OTHER';

export interface SpendingAnomalyReasonDto {
  readonly kind: SpendingAnomalyReasonKindDto;
  readonly categoryId: string | null;
  readonly counterpartyId: string | null;
  /** Mediana (categoría y contraparte) o percentil (contraparte nueva) en la moneda de reporte. */
  readonly reference: MoneyDto;
  /** Monto ÷ mediana con 1 decimal HALF_EVEN; `null` en la contraparte nueva. */
  readonly ratio: string | null;
  /** Puntaje robusto con 2 decimales; `null` con MAD igual a cero y en la contraparte nueva. */
  readonly robustScore: string | null;
  readonly sampleSize: number;
}

export interface SpendingAnomalyDto {
  readonly id: string;
  readonly transactionId: string;
  readonly transactionVersion: number;
  readonly transactionDate: string;
  /** `true` si la transacción se editó fuera de la ventana de evaluación desde la detección. */
  readonly transactionChanged: boolean;
  readonly amount: MoneyDto;
  readonly reportingAmount: MoneyDto;
  readonly categoryIds: readonly string[];
  readonly counterpartyId: string | null;
  readonly reasons: readonly SpendingAnomalyReasonDto[];
  readonly status: SpendingAnomalyStatusDto;
  readonly detectedAt: string;
  readonly decidedAt: string | null;
  readonly decidedBy: string | null;
  readonly dismissReason: SpendingAnomalyDismissReasonDto | null;
}

export interface SpendingAnomalyPageDto {
  /** `DISABLED` si la detección está deshabilitada en la instalación (la lista conserva lo ya detectado). */
  readonly featureStatus: 'ENABLED' | 'DISABLED';
  readonly items: readonly SpendingAnomalyDto[];
  readonly nextCursor: string | null;
}


// ───────────────────────────────────────────────────── add-forecast-accuracy

/** Indicadores de precisión de una serie y una cantidad de periodos hacia adelante (últimos 12 periodos evaluados). */
export interface ForecastAccuracyIndicatorsDto {
  /** Error absoluto medio en la moneda de la serie; `null` sin periodos evaluados. */
  readonly mae: MoneyDto | null;
  /** Porcentaje de reales dentro del intervalo del 80 %, con 2 decimales. */
  readonly coverage80: string | null;
  /** Promedio de esperado − real (positivo si sobreestima). */
  readonly bias: MoneyDto | null;
  /** Error escalado frente al ingenuo de un periodo (4 decimales); `null` si no hay o el ingenuo no se equivoca. */
  readonly mase: string | null;
  readonly periods: number;
}

/** Precisión a 1 periodo de una serie (`ForecastSeries.accuracy`); `degraded`: MASE > 1.2 en los 3 últimos periodos (D441). */
export interface ForecastSeriesAccuracyDto extends ForecastAccuracyIndicatorsDto {
  readonly degraded: boolean;
}

export interface ForecastAccuracySeriesDto {
  readonly scope: ForecastScopeDto;
  readonly scopeRef: string | null;
  readonly currency: string;
  readonly byMonthsAhead: readonly (ForecastAccuracyIndicatorsDto & { readonly monthsAhead: number })[];
  /** Pérdida de precisión a 1 periodo. */
  readonly degraded: boolean;
}

export interface ForecastAccuracyDto {
  readonly series: readonly ForecastAccuracySeriesDto[];
}

export interface ForecastEvaluationRowDto {
  readonly period: string;
  readonly actual: MoneyDto;
  readonly prediction: MoneyDto;
  readonly interval80: { readonly lower: MoneyDto; readonly upper: MoneyDto };
  /** Real menos esperado, con signo. */
  readonly error: MoneyDto;
  readonly absError: MoneyDto;
  readonly inInterval80: boolean;
  readonly inInterval95: boolean;
  readonly model: { readonly name: string; readonly version: string };
  readonly forecastRunId: string;
  readonly evaluatedAt: string;
}

export type ForecastEvaluationsStatusDto = 'AVAILABLE' | 'NO_EVALUATIONS' | 'DISABLED';

/** Evaluaciones de una serie y una cantidad de periodos hacia adelante (insumo del reporte 16 de REPORTING). */
export interface ForecastEvaluationsDto {
  readonly status: ForecastEvaluationsStatusDto;
  /** Primer periodo que se evaluará y desde qué fecha; `null` si hay evaluaciones o no hay ninguna corrida completada. */
  readonly firstEvaluation: { readonly period: string; readonly from: string } | null;
  readonly scope: ForecastScopeDto;
  readonly scopeRef: string | null;
  readonly currency: string;
  readonly monthsAhead: number;
  readonly rows: readonly ForecastEvaluationRowDto[];
  readonly indicators: ForecastAccuracyIndicatorsDto & { readonly degraded: boolean };
}

/**
 * Query pública (REPORTING, reporte 16): evaluaciones de los pronósticos frente al real. Lee `forecasting.forecast_evaluation`
 * en la unidad de trabajo del llamador si existe. Sin función de pronóstico: `DISABLED`, sin cifras.
 */
export interface ForecastAccuracyQuery {
  listEvaluations(input: {
    readonly workspaceId: string;
    readonly scope: ForecastScopeDto;
    readonly scopeRef?: string;
    /** Moneda de la serie (`LIQUID_VARIABLE_OUTFLOW`); por omisión la moneda de reporte. */
    readonly currency?: string;
    readonly monthsAhead: number;
    /** Etiquetas de periodo `YYYY-MM` (inclusive). */
    readonly from?: string;
    readonly to?: string;
  }): Promise<ForecastEvaluationsDto>;
  indicators(input: { readonly workspaceId: string }): Promise<ForecastAccuracyDto>;
}

export const FORECAST_ACCURACY_QUERY = Symbol.for('pf.forecasting.ForecastAccuracyQuery');

/** Métricas de calidad (docs/18): promedio por tipo de serie, sin identificadores ni montos. */
export const ACCURACY_METRICS = {
  mase: 'pf.ml.forecast.mase',
  coverage80: 'pf.ml.forecast.coverage80',
} as const;

export * from './portability.js';
