import { Module, type DynamicModule } from '@nestjs/common';
import type { AccountCatalogQuery } from '@pf/accounts/contracts';
import type {
  CategoryCatalogQuery,
  ClassificationMergeParticipant,
  CounterpartyCatalogQuery,
} from '@pf/classification/contracts';
import type { FxQuoteSideRatesPort, FxValuationPort } from '@pf/fx/contracts';
import type {
  AccountBalanceHistoryQuery,
  AccountBalancesQuery,
  AccountSetFlowQuery,
} from '@pf/ledger/contracts';
import type { EventConsumerDefinition } from '@pf/platform/events';
import { API_CONVENTIONS, type ApiConventionsOptions } from '@pf/platform/nest';
import type { Clock } from '@pf/shared-kernel';
import type {
  ConversionDetailQuery,
  NominalFlowQuery,
  NominalPortionQuery,
} from '@pf/transactions/contracts';
import type { Pool } from 'pg';
import { BudgetRiskQueries } from '../application/budget-risk.queries.js';
import {
  EvaluateBudgetRiskNotices,
  type BudgetRiskWatchSummary,
} from '../application/evaluate-budget-risk-notices.js';
import { CashFlowCalendarQueries } from '../application/cash-flow-calendar.queries.js';
import { DEFAULT_BUDGET_RISK_MIN_ELAPSED_DAYS } from '../domain/index.js';
import { DataVersionProjector } from '../application/data-version-projector.js';
import { EvaluateShortfallRisk } from '../application/evaluate-shortfall-risk.js';
import { HomeDigestComposer } from '../application/home-digest.query.js';
import {
  SpendableSettingsService,
  type SpendableSettingsAuditPort,
} from '../application/spendable-settings.use-cases.js';
import { NetWorthAtQueries, PeriodFlowsQueries } from '../application/closing-figures.queries.js';
import type { ForecastAccuracyQuery } from '@pf/forecasting/contracts';
import { ConversionCostQueries } from '../application/conversion-cost.queries.js';
import { ForecastVsActualQueries } from '../application/forecast-vs-actual.queries.js';
import { NetWorthHistoryQueries } from '../application/net-worth-history.queries.js';
import { FinancialReportsService } from '../application/financial-reports.exports.js';
import { SavedReportViewsService } from '../application/saved-report-views.js';
import type {
  DebtHistoryPort,
  DebtPortfolioPort,
  GoalHistoryPort,
  RecurringCostPort,
  SubscriptionHistoryPort,
} from '../application/ports/extended-reports.js';
import { PgSavedViewRepository } from '../infrastructure/pg-saved-views.js';
import type {
  BudgetVsActualPort,
  FinancialReportsDeps,
  LedgerActivityPort,
  ReconciliationMarksPort,
  ReportAuditPort,
} from '../application/ports/financial-reports.js';
import type {
  ClosingSnapshotsPort,
  FinancialPeriodsPort,
  GoalFlowsPort,
  GoalSummaryPort,
  NetWorthHistoryDeps,
  PendingTransactionsPort,
  PredictedForecastPort,
  ReportingMetricsPort,
  SpendableDeps,
  UpcomingCommitmentsPort,
  UpcomingPaymentsDeps,
  WorkspaceSettingsPort,
} from '../application/ports/index.js';
import { SpendableQueries } from '../application/spendable.queries.js';
import type { BudgetRiskDeps, BudgetRiskNotifierPort } from '../application/ports/budget-risk.js';
import type {
  ShortfallNotifierPort,
  ShortfallOutboxPort,
  ShortfallWorkspacesPort,
} from '../application/ports/index.js';
import { UpcomingPaymentsQueries } from '../application/upcoming-payments.queries.js';
import {
  DEFAULT_RATE_VALIDITY_WINDOW_DAYS,
  ReportSummaryQueries,
} from '../application/report-summary.queries.js';

export { DEFAULT_RATE_VALIDITY_WINDOW_DAYS };
import {
  REPORTING_DATA_VERSION_CONSUMER,
  REPORTING_INVALIDATING_EVENTS,
  type NetWorthQuery,
  type PeriodFlowsQuery,
} from '../contracts/index.js';
import {
  PgSpendableSettingsRepository,
  PgShortfallEpisodeRepository,
} from '../infrastructure/pg-cash-flow.js';
import { PgBudgetOverrunNoticeRepository } from '../infrastructure/pg-budget-risk.js';
import { PgDataVersionStore, PgReportingUnitOfWork } from '../infrastructure/pg-reporting.js';
import {
  FINANCIAL_REPORTS,
  FinancialReportsController,
  SAVED_REPORT_VIEWS,
} from './financial-reports-http.js';
import {
  BUDGET_RISK_QUERIES,
  CASH_FLOW_QUERIES,
  CONVERSION_COST_QUERIES,
  FORECAST_VS_ACTUAL_QUERIES,
  NET_WORTH_HISTORY_QUERIES,
  REPORT_SUMMARY_QUERIES,
  ReportingController,
  SPENDABLE_QUERIES,
  SPENDABLE_SETTINGS_SERVICE,
  UPCOMING_PAYMENTS_QUERIES,
} from './reporting-http.js';

export interface ReportingRuntimeOptions {
  readonly pool: Pool;
  readonly clock: Clock;
  /** Moneda de reporte y zona horaria (IDENTITY). */
  readonly workspaces: WorkspaceSettingsPort;
  /** Contratos públicos de los otros contextos (misma transacción de lectura). */
  readonly accounts: AccountCatalogQuery;
  readonly balances: AccountBalancesQuery;
  readonly flows: NominalFlowQuery;
  readonly categories: CategoryCatalogQuery;
  readonly rates: FxValuationPort;
  /**
   * Análisis de costo de conversiones (add-conversion-cost-analysis, D245): nombres de contrapartes (CLASSIFICATION),
   * revisión vigente de las conversiones (TRANSACTIONS), compra/venta paralela para el Could (FX) y día de inicio del
   * mes financiero (IDENTITY). Los dos últimos son opcionales.
   */
  readonly counterparties: CounterpartyCatalogQuery;
  readonly conversions: ConversionDetailQuery;
  readonly quoteSide?: FxQuoteSideRatesPort;
  readonly financialCalendar?: {
    calendarOf(
      workspaceId: string,
    ): Promise<{ readonly timeZone: string; readonly fiscalMonthStartDay: number }>;
  };
  /** Saldos por cuenta a varias fechas (LEDGER, add-net-worth-evolution). */
  readonly balanceHistory: AccountBalanceHistoryQuery;
  /**
   * Periodos financieros (PLANNING, `PeriodQuery`) y snapshots de cierre vigentes (`ClosingSnapshotQuery`). PLANNING
   * depende de REPORTING (cifras de cierre), así que la composición los entrega como puertos con resolución tardía.
   */
  readonly periods: FinancialPeriodsPort;
  readonly snapshots: ClosingSnapshotsPort;
  /**
   * COMMITMENTS (add-upcoming-payments): `UpcomingPaymentsQuery`, `CommittedQuery`, `ResolvedOccurrencesQuery` y
   * `DefinitionStatsQuery`. COMMITMENTS se compone después de REPORTING, así que la composición los entrega con
   * resolución tardía (como `periods`).
   */
  readonly commitments: UpcomingCommitmentsPort;
  /** Transacciones pendientes (TRANSACTIONS, `PendingFlowQuery`). */
  readonly pending: PendingTransactionsPort;
  /**
   * FORECAST (add-predicted-cash-flow-band): `LatestForecastQuery` y `LiquidVariableSpendQuery` para la banda del calendario
   * y el gasto esperado del Home. FORECAST se compone después de REPORTING: resolución tardía. Opcional.
   */
  readonly forecast?: PredictedForecastPort;
  /**
   * GOALS (add-savings-goals): Q9 del Home (`GoalSummaryQuery.listForHome`) y aportes netos del periodo
   * (`GoalFlowsQuery.netForRange`). Opcionales: sin ellos Q9 es `NO_DATA` con `CREATE_GOAL` y `goalContributions` va
   * vacío. GOALS se compone después de REPORTING, así que la composición los entrega con resolución tardía.
   */
  readonly goalSummary?: GoalSummaryPort;
  readonly goalFlows?: GoalFlowsPort;
  /**
   * Q5 del Home (add-spendable-amount): contratos públicos de COMMITMENTS (`CommittedQuery.listForSpendable`), GOALS
   * (`GoalReservationsQuery`, `GoalPlansQuery`), IDENTITY (`WorkspaceSettingsQuery`) y PLANNING (`BudgetVsActualQuery`).
   * Se componen después de REPORTING, así que la composición los entrega con resolución tardía. Los periodos y las
   * métricas son los de las demás consultas.
   */
  readonly spendable: Omit<SpendableDeps, 'periods' | 'metrics' | 'settings' | 'categories'>;
  /**
   * Auditoría de los cambios de los ajustes del disponible (`reporting.spendable_settings.updated`, misma unidad de
   * trabajo, add-cash-flow-forecast); opcional en pruebas.
   */
  readonly settingsAudit?: SpendableSettingsAuditPort;
  /** Histogramas de la consulta de próximos pagos (docs/35 D117); opcional. */
  readonly metrics?: ReportingMetricsPort;
  /**
   * Ventana de vigencia (días) de las tasas de valoración y de referencia (`REPORTING_RATE_VALIDITY_WINDOW`, docs/31
   * D53). La composición entrega el MISMO valor a FX (`createFxRuntime({ windowDays })`).
   */
  readonly rateValidityWindowDays?: number;
  /**
   * Reportes financieros (add-financial-reports): porciones nominales para el drill-down (TRANSACTIONS), flujo por
   * contrapartida de un conjunto de cuentas (LEDGER), primer asiento del workspace (LEDGER), presupuesto vs real y
   * conciliaciones cerradas. PLANNING se compone después de REPORTING: `budgets` llega con resolución tardía.
   */
  readonly portions: NominalPortionQuery;
  readonly accountFlows: AccountSetFlowQuery;
  readonly activity: LedgerActivityPort;
  readonly budgets: BudgetVsActualPort;
  readonly reconciliationMarks: ReconciliationMarksPort;
  /** Auditoría de las exportaciones (`reporting.report.exported`); opcional en pruebas. */
  readonly reportAudit?: ReportAuditPort;
  /**
   * Evaluación de pronósticos (add-forecast-accuracy, reporte 16): `ForecastAccuracyQuery` de FORECAST con resolución
   * tardía (FORECAST se compone después de REPORTING); sin él el reporte responde `DISABLED`.
   */
  readonly forecastAccuracy?: () => ForecastAccuracyQuery | undefined;
  /** Riesgo de exceder un presupuesto (add-budget-overrun-risk); sin él, el resumen trae `budgetRisk: null` y la consulta responde `DISABLED`. */
  readonly budgetRisk?: ReportingBudgetRiskOptions;
  /**
   * Reportes ampliados (add-financial-reports-extended): historial de metas (GOALS), pagos de préstamos y cartera de
   * deudas (DEBT), costos recurrentes y eventos de suscripciones (COMMITMENTS). Se componen después de REPORTING, así que
   * la composición los entrega con resolución tardía. Opcionales: sin ellos esos reportes responden 503.
   */
  readonly extended?: {
    readonly goals: GoalHistoryPort;
    readonly debtHistory: DebtHistoryPort;
    readonly portfolio: DebtPortfolioPort;
    readonly recurring: RecurringCostPort;
    readonly subscriptions: SubscriptionHistoryPort;
  };
}

/**
 * Riesgo de exceder un presupuesto (add-budget-overrun-risk): presupuesto vs real con las líneas completas (PLANNING),
 * ocurrencias resueltas con categoría (COMMITMENTS) y los ajustes (`REPORTING_BUDGET_RISK_*`). Las ocurrencias pendientes
 * salen de `commitments.listForCashFlow` y el pronóstico de `forecast`; se componen después de REPORTING (resolución tardía).
 */
export interface ReportingBudgetRiskOptions {
  readonly enabled: boolean;
  readonly minElapsedDays: number;
  readonly budgets: BudgetRiskDeps['budgets'];
  readonly listResolved: BudgetRiskDeps['commitments']['listResolved'];
}

export interface ReportingRuntime {
  readonly summary: ReportSummaryQueries;
  /** Riesgo de exceder cada línea del plan (`GET /periods/{periodId}/budget-risk`, add-budget-overrun-risk). */
  readonly budgetRisk: BudgetRiskQueries;
  /** Evolución del patrimonio por periodo financiero (`GET /reports/net-worth/history`, add-net-worth-evolution). */
  readonly history: NetWorthHistoryQueries;
  /** Análisis de costo de conversiones y su CSV (`GET /reports/conversion-costs[/export]`, add-conversion-cost-analysis). */
  readonly conversionCosts: ConversionCostQueries;
  /** Reporte 16 «Pronóstico vs real» (`GET /reports/forecast-vs-actual`, add-forecast-accuracy). */
  readonly forecastVsActual: ForecastVsActualQueries;
  /** Próximos pagos, comprometido del periodo, saldo proyectado y pagos sorpresa (add-upcoming-payments). */
  readonly upcoming: UpcomingPaymentsQueries;
  /** Detalle del disponible para gastar (`GET /reports/spendable`, add-spendable-amount). */
  readonly spendable: SpendableQueries;
  /** Calendario de flujo de caja y riesgo de déficit (`GET /reports/cash-flow-calendar`, add-cash-flow-forecast). */
  readonly cashFlow: CashFlowCalendarQueries;
  /** Ajustes del disponible (`GET`/`PUT /reports/spendable/settings`). */
  readonly spendableSettings: SpendableSettingsService;
  /** Resumen del Home para el digest por email (contrato público `HomeDigestQuery`; sin ruta HTTP). */
  readonly digest: HomeDigestComposer;
  /** Flujos del periodo para el cierre de mes (contrato público `PeriodFlowsQuery`; sin ruta HTTP). */
  readonly periodFlows: PeriodFlowsQuery;
  /** Patrimonio a una fecha de corte para el cierre de mes (contrato público `NetWorthQuery`; sin ruta HTTP). */
  readonly netWorth: NetWorthQuery;
  /** Reportes financieros, drill-down y exportaciones CSV (add-financial-reports). */
  readonly reports: FinancialReportsService;
  /** Vistas guardadas de reportes, personales por usuario (add-financial-reports-extended). */
  readonly savedViews: SavedReportViewsService;
  /** Ventana de vigencia efectiva (días). */
  readonly rateValidityWindowDays: number;
}

/** Composición de REPORTING (solo lectura) sobre PostgreSQL. */
export function createReportingRuntime(options: ReportingRuntimeOptions): ReportingRuntime {
  const rateValidityWindowDays = options.rateValidityWindowDays ?? DEFAULT_RATE_VALIDITY_WINDOW_DAYS;
  const budgetRiskOptions = options.budgetRisk;
  const budgetRisk = new BudgetRiskQueries({
    uow: new PgReportingUnitOfWork(options.pool),
    workspaces: options.workspaces,
    periods: options.periods,
    clock: options.clock,
    rates: options.rates,
    categories: options.categories,
    budgets: budgetRiskOptions?.budgets ?? { getForPeriod: async () => null },
    commitments: {
      listForCashFlow: (query) => options.commitments.listForCashFlow(query),
      listResolved: budgetRiskOptions?.listResolved ?? (async () => []),
    },
    ...(options.forecast ? { forecast: options.forecast } : {}),
    enabled: budgetRiskOptions?.enabled ?? false,
    minElapsedDays: budgetRiskOptions?.minElapsedDays ?? DEFAULT_BUDGET_RISK_MIN_ELAPSED_DAYS,
    rateValidityWindowDays,
    ...(options.metrics ? { metrics: options.metrics } : {}),
  });
  const deps: NetWorthHistoryDeps & UpcomingPaymentsDeps = {
    uow: new PgReportingUnitOfWork(options.pool),
    workspaces: options.workspaces,
    accounts: options.accounts,
    balances: options.balances,
    flows: options.flows,
    categories: options.categories,
    rates: options.rates,
    versions: new PgDataVersionStore(),
    clock: options.clock,
    rateValidityWindowDays,
    periods: options.periods,
    snapshots: options.snapshots,
    balanceHistory: options.balanceHistory,
    commitments: options.commitments,
    pending: options.pending,
    ...(options.forecast ? { forecast: options.forecast } : {}),
    ...(budgetRiskOptions?.enabled ? { budgetRisk } : {}),
    ...(options.goalSummary ? { goalSummary: options.goalSummary } : {}),
    ...(options.goalFlows ? { goalFlows: options.goalFlows } : {}),
    ...(options.metrics ? { metrics: options.metrics } : {}),
    spendable: {
      ...options.spendable,
      periods: options.periods,
      settings: new PgSpendableSettingsRepository(),
      categories: options.categories,
      ...(options.metrics ? { metrics: options.metrics } : {}),
    },
  };
  const conversionCosts = new ConversionCostQueries({
    uow: deps.uow,
    workspaces: options.workspaces,
    accounts: options.accounts,
    counterparties: options.counterparties,
    conversions: options.conversions,
    rates: options.rates,
    ...(options.quoteSide ? { quoteSide: options.quoteSide } : {}),
    periods: options.periods,
    ...(options.financialCalendar ? { calendar: options.financialCalendar } : {}),
    clock: options.clock,
    rateValidityWindowDays,
  });
  const forecastVsActual = new ForecastVsActualQueries({
    uow: deps.uow,
    accuracy: options.forecastAccuracy ?? (() => undefined),
    ...(options.reportAudit ? { audit: options.reportAudit } : {}),
    clock: options.clock,
  });
  const reportDeps: FinancialReportsDeps = {
    uow: deps.uow,
    workspaces: options.workspaces,
    accounts: options.accounts,
    categories: options.categories,
    rates: options.rates,
    versions: deps.versions,
    clock: options.clock,
    flows: options.flows,
    portions: options.portions,
    accountFlows: options.accountFlows,
    balanceHistory: options.balanceHistory,
    periods: options.periods,
    ...(options.financialCalendar ? { calendar: options.financialCalendar } : {}),
    activity: options.activity,
    budgets: options.budgets,
    marks: options.reconciliationMarks,
    ...(options.reportAudit ? { audit: options.reportAudit } : {}),
    ...(options.metrics ? { metrics: options.metrics } : {}),
    rateValidityWindowDays,
    ...(options.extended
      ? {
          extended: {
            ...options.extended,
            conversions: options.conversions,
            conversionCosts,
            counterparties: options.counterparties,
            savedViews: new PgSavedViewRepository(),
          },
        }
      : {}),
  };
  return {
    rateValidityWindowDays,
    budgetRisk,
    reports: new FinancialReportsService(reportDeps),
    savedViews: new SavedReportViewsService(reportDeps),
    summary: new ReportSummaryQueries(deps),
    history: new NetWorthHistoryQueries(deps),
    upcoming: new UpcomingPaymentsQueries(deps),
    spendable: new SpendableQueries(deps, deps.spendable as SpendableDeps),
    cashFlow: new CashFlowCalendarQueries(deps),
    spendableSettings: new SpendableSettingsService({
      uow: deps.uow,
      repository: new PgSpendableSettingsRepository(),
      categories: options.categories,
      audit: options.settingsAudit ?? { updated: async () => undefined },
    }),
    digest: new HomeDigestComposer(deps),
    periodFlows: new PeriodFlowsQueries(deps),
    netWorth: new NetWorthAtQueries(deps),
    conversionCosts,
    forecastVsActual,
  };
}

/**
 * Consumidor idempotente `reporting.data-version` para el worker: incrementa `reporting.workspace_data_version` en la
 * transacción del inbox (un evento duplicado no incrementa dos veces, INV-028).
 */
export function reportingDataVersionConsumer(): EventConsumerDefinition {
  const projector = new DataVersionProjector(new PgDataVersionStore());
  return {
    consumer: REPORTING_DATA_VERSION_CONSUMER,
    events: REPORTING_INVALIDATING_EVENTS.map((e) => ({ type: e.type, version: e.version })),
    handler: (event) => projector.on(event),
    // Entrega agrupada (optimize-consumer-throughput): el efecto es un contador por workspace, igual en cualquier orden.
    grouping: {},
    groupHandler: (events) => projector.onGroup(events),
  };
}

export interface ReportingModuleOptions {
  readonly runtime: ReportingRuntime;
  readonly conventions: ApiConventionsOptions;
}

/** Módulo HTTP de REPORTING (`/reports/summary`, `/reports/net-worth/history`, próximos pagos y pagos sorpresa). */
@Module({})
export class ReportingModule {
  static register(options: ReportingModuleOptions): DynamicModule {
    return {
      module: ReportingModule,
      controllers: [ReportingController, FinancialReportsController],
      providers: [
        { provide: API_CONVENTIONS, useValue: options.conventions },
        { provide: REPORT_SUMMARY_QUERIES, useValue: options.runtime.summary },
        { provide: NET_WORTH_HISTORY_QUERIES, useValue: options.runtime.history },
        { provide: UPCOMING_PAYMENTS_QUERIES, useValue: options.runtime.upcoming },
        { provide: SPENDABLE_QUERIES, useValue: options.runtime.spendable },
        { provide: CASH_FLOW_QUERIES, useValue: options.runtime.cashFlow },
        { provide: BUDGET_RISK_QUERIES, useValue: options.runtime.budgetRisk },
        { provide: SPENDABLE_SETTINGS_SERVICE, useValue: options.runtime.spendableSettings },
        { provide: CONVERSION_COST_QUERIES, useValue: options.runtime.conversionCosts },
        { provide: FORECAST_VS_ACTUAL_QUERIES, useValue: options.runtime.forecastVsActual },
        { provide: FINANCIAL_REPORTS, useValue: options.runtime.reports },
        { provide: SAVED_REPORT_VIEWS, useValue: options.runtime.savedViews },
      ],
    };
  }
}

export interface CashFlowWatchOptions {
  readonly pool: Pool;
  readonly clock: Clock;
  /** Calendario de flujo de caja del `ReportingRuntime` (`runtime.cashFlow`). */
  readonly calendar: Pick<CashFlowCalendarQueries, 'evaluateRisk'>;
  /** Workspaces activos con su zona y moneda base (directorio de IDENTITY). */
  readonly workspaces: ShortfallWorkspacesPort;
  /** Outbox transaccional (misma unidad de trabajo del episodio). */
  readonly outbox: ShortfallOutboxPort;
  /** Entrega directa a NOTIFY (`NotificationIntakePort`, D249). */
  readonly notifier: ShortfallNotifierPort;
  /** `REPORTING_SHORTFALL_ALERT_HORIZON_DAYS` (7, 30, 60 o 90; 30 por omisión). */
  readonly horizonDays: number;
  readonly newId: () => string;
}

/**
 * Job `reporting.cash-flow-watch` (openspec add-cash-flow-forecast, decisión 13; D381): evalúa el riesgo de déficit de cada
 * workspace, UNO a UNO, y abre, sostiene o cierra el episodio de cada moneda. Corre en el worker (rol `pf_worker`) y no
 * agrega consumidores ni conexiones: usa la `JobQueue` existente.
 */
export function createCashFlowWatch(options: CashFlowWatchOptions): EvaluateShortfallRisk {
  return new EvaluateShortfallRisk(
    {
      uow: new PgReportingUnitOfWork(options.pool),
      workspaces: options.workspaces,
      episodes: new PgShortfallEpisodeRepository(),
      outbox: options.outbox,
      notifier: options.notifier,
      ids: { next: options.newId },
      clock: options.clock,
      horizonDays: options.horizonDays,
    },
    options.calendar,
  );
}

export interface BudgetRiskWatchOptions {
  readonly pool: Pool;
  readonly clock: Clock;
  /** Riesgo de presupuesto del `ReportingRuntime` (`runtime.budgetRisk`). */
  readonly queries: Pick<BudgetRiskQueries, 'evaluateCurrent'>;
  readonly workspaces: ShortfallWorkspacesPort;
  /** Entrega directa a NOTIFY (`NotificationIntakePort`, D249), en la misma unidad de trabajo del aviso. */
  readonly notifier: BudgetRiskNotifierPort;
  /** `REPORTING_BUDGET_RISK_ENABLED`. */
  readonly enabled: boolean;
}

/**
 * Paso de avisos de riesgo de presupuesto dentro de `reporting.cash-flow-watch` (openspec add-budget-overrun-risk,
 * decisión 7): después del paso del flujo de caja y por workspace, UNO a UNO. No agrega consumidores ni conexiones: usa la
 * `JobQueue` y el pool del worker existentes.
 */
export function createBudgetRiskWatch(options: BudgetRiskWatchOptions): EvaluateBudgetRiskNotices {
  return new EvaluateBudgetRiskNotices({
    uow: new PgReportingUnitOfWork(options.pool),
    workspaces: options.workspaces,
    source: options.queries,
    notices: new PgBudgetOverrunNoticeRepository(),
    notifier: options.notifier,
    clock: options.clock,
    enabled: options.enabled,
  });
}

export { EvaluateBudgetRiskNotices, type BudgetRiskWatchSummary };
export { EvaluateShortfallRisk, type ShortfallWatchSummary } from '../application/evaluate-shortfall-risk.js';
export { CASH_FLOW_WATCH_JOB } from '../contracts/index.js';
export { REPORTING_DATA_VERSION_CONSUMER } from '../contracts/index.js';
export type { WorkspaceSettingsPort };

export {
  ReportsReconciliation,
  type LedgerTrialPort,
  type ReconciliationReports,
} from '../application/reports-reconciliation.js';
import { PgReportingMergeParticipant } from '../infrastructure/pg-classification-merge.js';
export { describeMismatch, type ReconciliationMismatch } from '../domain/index.js';
export type { DrillDownParams } from '../application/financial-reports.exports.js';

/** Participante de REPORTING en la fusión de categorías (add-category-and-counterparty-merge): categorías esenciales del disponible. */
export function createClassificationMergeParticipant(): ClassificationMergeParticipant {
  return new PgReportingMergeParticipant();
}
