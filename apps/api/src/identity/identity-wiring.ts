import { randomUUID } from 'node:crypto';
import type { ModuleMetadata } from '@nestjs/common';
import {
  AuditModule,
  createAuditRuntime,
  type AuditPort,
  type AuthorizationDenialPort,
  type DenialObserver,
  type LifecyclePort,
} from '@pf/audit/interface/audit.module';
import { ACCOUNTS_AUDIT_POLICY } from '@pf/accounts/contracts';
import type { AccountsRuntime } from '@pf/accounts/interface/accounts.module';
import { ACCOUNT_LIFECYCLE_MACHINE } from '@pf/accounts/interface/accounts.module';
import {
  CLASSIFICATION_AUDIT_POLICY,
  type ClassificationMergeParticipant,
  type CounterpartyCatalogQuery,
} from '@pf/classification/contracts';
import { createClassificationMergeParticipant as commitmentsMergeParticipant } from '@pf/commitments/interface/commitments.module';
import { createClassificationMergeParticipant as debtMergeParticipant } from '@pf/debt/interface/debt.module';
import { createClassificationMergeParticipant as importsMergeParticipant } from '@pf/imports/interface/imports.module';
import { createClassificationMergeParticipant as planningMergeParticipant } from '@pf/planning/interface/planning.module';
import { createClassificationMergeParticipant as reportingMergeParticipant } from '@pf/reporting/interface/reporting.module';
import { createClassificationMergeParticipant as transactionsMergeParticipant } from '@pf/transactions/interface/transactions.module';
import { COMMITMENTS_AUDIT_POLICY } from '@pf/commitments/contracts';
import { importsPortsFor, type DocumentsRef } from '../imports/imports-wiring.js';
import {
  CommitmentsModule,
  createCommitmentsRuntime,
  type CommitmentsRuntime,
  RECURRING_DEFINITION_LIFECYCLE_MACHINE,
  RECURRING_OCCURRENCE_LIFECYCLE_MACHINE,
  SUBSCRIPTION_LIFECYCLE_MACHINE,
  type CounterpartyNames,
  type FinancialPeriodPort,
} from '@pf/commitments/interface/commitments.module';
import {
  CATEGORY_LIFECYCLE_MACHINE,
  ClassificationModule,
  COUNTERPARTY_LIFECYCLE_MACHINE,
  createClassificationRuntime,
} from '@pf/classification/interface/classification.module';
import { DEBT_AUDIT_POLICY } from '@pf/debt/contracts';
import {
  DebtModule,
  LOAN_LIFECYCLE_MACHINE,
  createCardsRuntime,
  createDebtRuntime,
  createDebtSummaryRuntime,
  type CardsRuntime,
  type DebtRuntime,
} from '@pf/debt/interface/debt.module';
import { FX_AUDIT_POLICY } from '@pf/fx/contracts';
import {
  FORECASTING_AUDIT_POLICY,
  FORECAST_RUN_LIFECYCLE_MACHINE,
  ForecastingModule,
  createForecastingRuntime,
  type ForecastingRuntime,
} from '@pf/forecasting/interface/forecasting.module';
import {
  forecastingAnomalyPorts,
  forecastingMetrics,
  forecastingKnownPorts,
  forecastingReadPorts,
  forecastingServiceClient,
  forecastingSettingsFrom,
  type ForecastingConfig,
} from '../forecasting/forecasting-wiring.js';
import { GOALS_AUDIT_POLICY } from '@pf/goals/contracts';
import {
  GOAL_LIFECYCLE_MACHINE,
  GoalsModule,
  createGoalsRuntime,
  type GoalsRuntime,
} from '@pf/goals/interface/goals.module';
import {
  createFxRuntime,
  EXCHANGE_RATE_LIFECYCLE_MACHINE,
  FxModule,
  parseFxProviderSettings,
} from '@pf/fx/interface/fx.module';
import { DOCUMENTS_AUDIT_POLICY } from '@pf/documents/contracts';
import {
  DOCUMENT_LIFECYCLE_MACHINE,
  DocumentsModule,
  disabledDocumentsRuntime,
  type DocumentsRuntime,
} from '@pf/documents/interface/documents.module';
import { IDENTITY_AUDIT_POLICY, type WorkspaceCalendarQuery } from '@pf/identity/contracts';
import { IMPORTS_AUDIT_POLICY } from '@pf/imports/contracts';
import { RULES_AUDIT_POLICY } from '@pf/rules/contracts';
import { RulesModule, createRulesRuntime, type RulesRuntime } from '@pf/rules/interface/rules.module';
import {
  createImportsRuntime,
  IMPORT_JOB_LIFECYCLE_MACHINE,
  IMPORT_CONNECTION_LIFECYCLE_MACHINE,
  ImportsModule,
  type BankingRuntimeOptions,
  type ImportsRuntime,
} from '@pf/imports/interface/imports.module';
import {
  IdentityModule,
  identityActiveWorkspaces,
  identityUserLocales,
  identityUserLocaleTags,
  identityWorkspaceCalendar,
  identityWorkspaceCalendarDirectory,
  identityWorkspaceSettings,
  identityWorkspaceSettingsDirectory,
  identityWorkspaceReserveDirectory,
  identityWorkspaceSettingsQuery,
  identityUserDisplayNames,
  identityWorkspaceTimeZones,
  RecentAuthPolicy,
  type DemoDataOptions,
  type OutboxPort,
} from '@pf/identity/interface/identity.module';
import { NOTIFICATIONS_AUDIT_POLICY, type NotificationIntakePort } from '@pf/notifications/contracts';
import {
  createNotificationsApiRuntime,
  NotificationsModule,
} from '@pf/notifications/interface/notifications.module';
import {
  PLANNING_AUDIT_POLICY,
  type BudgetVsActualQuery,
  type ClosingSnapshotQuery,
  type PeriodQuery,
} from '@pf/planning/contracts';
import {
  createPlanningRuntime,
  FINANCIAL_PERIOD_LIFECYCLE_MACHINE,
  PlanningModule,
} from '@pf/planning/interface/planning.module';
import {
  JWKS_METRICS,
  currentRequestContext,
  type JwksObserver,
  type JwtVerifierOptions,
} from '@pf/platform/api';
import { otelCounters, otelHistograms, type CounterMetrics } from '@pf/platform/otel';
import { demoDataEnabled, type ApiConfig, type WorkerConfig } from '@pf/platform/config';
import { bankingOptionsFrom, feesCategoryPort } from '../imports/banking-wiring.js';
import type { JobQueue } from '@pf/platform/queue';
import { DEMO_MANIFEST } from '../demo/dataset/demo-plan.js';
import { demoJobsPort } from '../demo/demo-jobs-port.js';
import { PgOutboxWriter, type DomainEventDraft, type OutboxWriter } from '@pf/platform/events';
import type { Logger } from '@pf/platform/logging';
import type { ApiConventionsOptions } from '@pf/platform/nest';
import {
  createReportingRuntime,
  DEFAULT_RATE_VALIDITY_WINDOW_DAYS,
  ReportingModule,
} from '@pf/reporting/interface/reporting.module';
import { REPORTING_AUDIT_POLICY } from '@pf/reporting/contracts';
import {
  createTransactionsRuntime,
  RECONCILIATION_LIFECYCLE_MACHINE,
  TRANSACTION_LIFECYCLE_MACHINE,
  TransactionsModule,
} from '@pf/transactions/interface/transactions.module';
import { TRANSACTIONS_AUDIT_POLICY, type CounterpartyCategoryUsageQuery } from '@pf/transactions/contracts';
import type { AuditHistoryQuery, LifecycleExportLoaders } from '@pf/audit/contracts';
import type { Clock } from '@pf/shared-kernel';
import type { Pool } from 'pg';
import { eventSchemaRegistry } from '../runtime/event-contracts.js';
import {
  accountCustomFields,
  accountsImports,
  accountsRuntime,
  institutionCatalogReader,
  workspaceCalendar,
} from '../accounts/accounts-wiring.js';
import { LedgerHttpModule } from '../ledger/ledger-http.js';
import { workspaceCreatedHook } from './workspace-provisioning.js';
import { portabilityOptions } from '../portability/portability-wiring.js';
import { documentsRuntimeFor } from '../documents/documents-wiring.js';
import { documentsRestoreJobsPort } from '../documents/restore-jobs.js';
import type { S3Client } from '@aws-sdk/client-s3';

/**
 * Logs y métricas del JWKS remoto (add-workspace-identity design §3): refetch fallido ⇒ `warn` (o `error` si ya no
 * queda JWKS de respaldo) + `pf.auth.jwks_refresh_failures`; token verificado con el JWKS de respaldo ⇒
 * `pf.auth.jwks_fallback`.
 */
export function jwksObserver(
  logger: Pick<Logger, 'warn' | 'error'>,
  counters: CounterMetrics = otelCounters('pfos.identity'),
): JwksObserver {
  return {
    refreshFailed: ({ error, fallbackAgeMs }) => {
      counters.increment(JWKS_METRICS.refreshFailures, { fallback: String(fallbackAgeMs !== null) });
      if (fallbackAgeMs === null) {
        logger.error(
          { err: error },
          'JWKS del IdP no disponible y sin JWKS de respaldo vigente: tokens rechazados',
        );
      } else {
        logger.warn(
          { err: error, fallbackAgeSeconds: Math.round(fallbackAgeMs / 1000) },
          'JWKS del IdP no disponible: se usa el último JWKS conocido',
        );
      }
    },
    fallbackUsed: () => counters.increment(JWKS_METRICS.fallback, {}),
  };
}

/** Opciones JWT desde el contrato de configuración (`OIDC_*`); `undefined` si no hay emisor configurado. */
export function jwtOptionsFromConfig(
  config: ApiConfig,
  logger?: Pick<Logger, 'warn' | 'error'>,
): JwtVerifierOptions | undefined {
  if (!config.OIDC_ISSUER_URL) return undefined;
  const issuer = config.OIDC_ISSUER_URL.replace(/\/+$/, '');
  const parties = (config.OIDC_AUTHORIZED_PARTIES ?? '')
    .split(',')
    .map((c) => c.trim())
    .filter((c) => c.length > 0);
  return {
    issuer,
    audience: config.OIDC_API_AUDIENCE,
    profile: config.OIDC_PROFILE,
    requiredScope: config.OIDC_REQUIRED_SCOPE,
    clockSkewSeconds: config.OIDC_CLOCK_SKEW_SECONDS,
    ...(parties.length > 0 ? { authorizedParties: parties } : {}),
    jwks: new URL(config.OIDC_JWKS_URI ?? `${issuer}/protocol/openid-connect/certs`),
    jwksFallbackMaxAgeMs: config.OIDC_JWKS_FALLBACK_MAX_AGE,
    ...(logger ? { jwksObserver: jwksObserver(logger) } : {}),
  };
}

/**
 * `OutboxPort` de IDENTITY sobre el outbox transaccional real (openspec add-event-outbox, cierra la tarea 6.3 de
 * add-workspace-identity): el evento se escribe en la transacción de la Unit of Work del caso de uso y se valida
 * contra contracts/events.
 */
export function outboxPort(writer: OutboxWriter = new PgOutboxWriter(eventSchemaRegistry())): OutboxPort {
  return {
    append: async (event) => {
      await writer.append(event);
    },
  };
}

/** `OutboxPort` de CLASSIFICATION (`classification.CategoryArchived.v1`) sobre el outbox transaccional real. */
export function classificationOutbox(writer: OutboxWriter = new PgOutboxWriter(eventSchemaRegistry())): {
  append(event: Parameters<OutboxWriter['append']>[0]): Promise<void>;
  appendMany?(events: readonly Parameters<OutboxWriter['append']>[0][]): Promise<void>;
} {
  return {
    append: async (event) => {
      await writer.append(event);
    },
    // Operaciones masivas (add-bulk-edit): sentencia multi-fila si el escritor la ofrece.
    ...(writer.appendMany
      ? {
          appendMany: async (events: readonly Parameters<OutboxWriter['append']>[0][]) => {
            await writer.appendMany!(events as readonly DomainEventDraft[]);
          },
        }
      : {}),
  };
}

/** Máquinas de estado del recorrido (add-lifecycle-timeline). */
export const LIFECYCLE_MACHINES = [
  TRANSACTION_LIFECYCLE_MACHINE,
  ACCOUNT_LIFECYCLE_MACHINE,
  EXCHANGE_RATE_LIFECYCLE_MACHINE,
  // docs/31 D52: catálogos de CLASSIFICATION.
  CATEGORY_LIFECYCLE_MACHINE,
  COUNTERPARTY_LIFECYCLE_MACHINE,
  // add-financial-periods (Phase 2): periodo financiero de PLANNING.
  FINANCIAL_PERIOD_LIFECYCLE_MACHINE,
  // add-reconciliation (Phase 2): sesión de reconciliación de TRANSACTIONS.
  RECONCILIATION_LIFECYCLE_MACHINE,
  // add-recurrence-engine (Phase 3): definición y ocurrencia recurrente de COMMITMENTS.
  RECURRING_DEFINITION_LIFECYCLE_MACHINE,
  RECURRING_OCCURRENCE_LIFECYCLE_MACHINE,
  // add-subscriptions (Phase 3): suscripción de COMMITMENTS (docs/35 D138).
  SUBSCRIPTION_LIFECYCLE_MACHINE,
  // add-loans (Phase 4): préstamo de DEBT.
  LOAN_LIFECYCLE_MACHINE,
  // add-savings-goals (Phase 4): meta de ahorro de GOALS.
  GOAL_LIFECYCLE_MACHINE,
  // add-document-attachments (Phase 6): documento adjunto de DOCUMENTS.
  DOCUMENT_LIFECYCLE_MACHINE,
  // add-import-pipeline (Phase 6): importación de IMPORTS (D151).
  IMPORT_JOB_LIFECYCLE_MACHINE,
  // add-banking-providers (Phase 6): conexión con un proveedor de movimientos externos.
  IMPORT_CONNECTION_LIFECYCLE_MACHINE,
  // add-ml-forecasting-service (Phase 8): corrida de pronóstico de FORECAST.
  FORECAST_RUN_LIFECYCLE_MACHINE,
];

/** Allow-lists de redacción de auditoría de cada contexto (add-audit-trail). */
export const AUDIT_POLICIES = [
  IDENTITY_AUDIT_POLICY,
  CLASSIFICATION_AUDIT_POLICY,
  ACCOUNTS_AUDIT_POLICY,
  TRANSACTIONS_AUDIT_POLICY,
  FX_AUDIT_POLICY,
  PLANNING_AUDIT_POLICY,
  // add-alerts (Phase 2): los cambios de preferencias de notificaciones se auditan (docs/33 D92).
  NOTIFICATIONS_AUDIT_POLICY,
  // add-recurrence-engine (Phase 3): definiciones y ocurrencias recurrentes.
  COMMITMENTS_AUDIT_POLICY,
  // add-basic-csv-import (Phase 3): importaciones CSV (sin celdas, descripciones ni montos de filas).
  IMPORTS_AUDIT_POLICY,
  // add-loans (Phase 4): préstamos, pagos, tablas del banco y comparaciones.
  DEBT_AUDIT_POLICY,
  // add-savings-goals (Phase 4): metas, movimientos, reservas y sugerencias.
  GOALS_AUDIT_POLICY,
  // add-document-attachments (Phase 6): documentos y vínculos (nunca el nombre original ni el contenido).
  DOCUMENTS_AUDIT_POLICY,
  // add-rule-engine (Phase 6): reglas de clasificación (condiciones y acciones como texto JSON).
  RULES_AUDIT_POLICY,
  // add-financial-reports (Phase 7): exportación de reportes (reporte, filtros y filas; nunca el contenido).
  REPORTING_AUDIT_POLICY,
  // add-ml-forecasting-service (Phase 8): corrida de pronóstico (sin montos).
  FORECASTING_AUDIT_POLICY,
];

/**
 * Observador de los fallos de autorización auditados (add-global-audit-view): `pf.authz.denied` por código de rechazo
 * (baja cardinalidad: nunca usuario ni workspace; el exportador Prometheus lo publica como `pf_authz_denied_total`) y
 * `warn` cuando la escritura de auditoría del rechazo falla (el rechazo sigue siendo un 403).
 */
export function authzDenialObserver(
  logger: Pick<Logger, 'warn'>,
  counters: CounterMetrics = otelCounters('@pf/audit'),
): DenialObserver {
  return {
    denied: (code) => counters.increment('pf.authz.denied', { code }),
    writeFailed: (error) => {
      counters.increment('pf.authz.denial_audit_failures', {});
      logger.warn(
        { err: error },
        'no se pudo auditar un fallo de autorización (el rechazo sigue siendo 403)',
      );
    },
  };
}

/**
 * Composición de AUDIT (openspec add-audit-trail): `AuditPort` sobre `audit.audit_log` en la misma transacción que
 * cada comando, con las allow-lists de redacción de cada contexto y la zona horaria del workspace de IDENTITY.
 */
export function auditRuntime(input: {
  readonly config: Pick<ApiConfig, 'AUDIT_IP_HMAC_KEY'>;
  readonly pool: Pool;
  readonly conventions: ApiConventionsOptions;
  readonly logger: Logger;
}) {
  if (!input.config.AUDIT_IP_HMAC_KEY) {
    input.logger.warn('AUDIT_IP_HMAC_KEY ausente: clave HMAC de IP efímera (solo local/ci)');
  }
  return createAuditRuntime({
    pool: input.pool,
    clock: input.conventions.clock,
    ...(input.config.AUDIT_IP_HMAC_KEY ? { ipHmacKeys: input.config.AUDIT_IP_HMAC_KEY } : {}),
    policies: AUDIT_POLICIES,
    timeZones: identityWorkspaceTimeZones(input.pool),
    // fix-phase-2-gaps: nombre visible de los actores en el CSV global del log.
    userNames: identityUserDisplayNames(),
    // add-global-audit-view: los fallos de autorización se limitan con el RATE_LIMIT_STORE de la API y se observan.
    ...(input.conventions.rateLimit ? { denialLimiter: input.conventions.rateLimit.limiter } : {}),
    denialObserver: authzDenialObserver(input.logger),
    // add-lifecycle-timeline: máquinas de estado declaradas por cada contexto dueño (dato puro, una sola fuente).
    machines: LIFECYCLE_MACHINES,
  });
}

/** Consulta del recorrido (add-lifecycle-timeline) que reciben FX, ACCOUNTS y TRANSACTIONS. */
type FinanceLifecycleQuery = ReturnType<typeof createAuditRuntime>['lifecycleQuery'];

/**
 * Runtimes de los contextos financieros sobre PostgreSQL (CLASSIFICATION, FX, LEDGER + ACCOUNTS, TRANSACTIONS,
 * REPORTING) con sus puertos públicos cableados. Lo usan la API y el cargador de datos demo del worker (add-demo-data:
 * MISMOS casos de uso que la operación real).
 */
export function financeRuntimes(input: {
  /** Solo el benchmark del import: mide los pasos de `recordBatch` de TRANSACTIONS. */
  readonly batchTimer?: Parameters<typeof createTransactionsRuntime>[0]['batchTimer'];
  readonly pool: Pool;
  readonly clock: Clock;
  readonly audit: AuditPort;
  readonly lifecycle: LifecyclePort;
  readonly lifecycleQuery: FinanceLifecycleQuery;
  readonly history: AuditHistoryQuery;
  readonly logger: Logger;
  readonly config: Pick<ApiConfig, 'APP_TIMEZONE'> &
    Partial<
      Pick<
        ApiConfig,
        | 'REPORTING_RATE_VALIDITY_WINDOW'
        | 'REPORTING_BUDGET_RISK_ENABLED'
        | 'REPORTING_BUDGET_RISK_MIN_ELAPSED_DAYS'
        | 'PLANNING_PERIOD_LOOKAHEAD'
        | 'PLANNING_HISTORY_DEFAULT_PERIODS'
        | 'PLANNING_HISTORY_MAX_PERIODS'
        | 'PLANNING_HISTORY_MIN_VALID_RATIO'
        | 'PLANNING_HISTORY_OUTLIER_MIN_SAMPLE'
        | 'PLANNING_HISTORY_OUTLIER_IQR_FACTOR'
        | 'COMMITMENTS_HORIZON_DAYS'
        | 'IMPORT_CSV_MAX_BYTES'
        | 'IMPORT_CSV_MAX_ROWS'
        | 'IMPORT_CSV_MAX_COLUMNS'
        | 'IMPORT_PERSIST_BATCH_SIZE'
        | 'IMPORT_REVIEW_TTL'
        | 'IMPORT_FUTURE_DATE_TOLERANCE_DAYS'
        | 'ACCOUNTS_INSTITUTION_CATALOG_DIR'
        | 'RULES_MAX_PER_WORKSPACE'
        | 'RULES_DRY_RUN_MAX_DAYS'
        | 'RULES_DRY_RUN_MAX_TRANSACTIONS'
        | 'RULES_APPLY_MAX_ITEMS'
        | 'RULES_SUGGEST_WINDOW_DAYS'
        | 'RULES_SUGGEST_MAX_WINDOW_DAYS'
        | 'RULES_SUGGEST_MIN_SUPPORT'
        | 'RULES_SUGGEST_MIN_CONFIDENCE'
        | 'RULES_SUGGEST_HIGH_CONFIDENCE'
        | 'RULES_SUGGEST_HIGH_MIN_SUPPORT'
        | 'RULES_SUGGEST_MAX_EVIDENCE'
        | 'RULES_SUGGEST_MAX_RESULTS'
        | 'RULES_CATEGORY_SUGGEST_ENABLED'
        | 'RULES_CATEGORY_SUGGEST_WINDOW_DAYS'
        | 'RULES_CATEGORY_SUGGEST_MAX_EVIDENCE'
        | 'RULES_CATEGORY_SUGGEST_MIN_SUPPORT'
        | 'RULES_CATEGORY_SUGGEST_MIN_CONFIDENCE'
        | 'RULES_CATEGORY_SUGGEST_CACHE_TTL_SECONDS'
        | 'IMPORT_MAX_ROWS'
        | 'IMPORT_PROCESSING_TIMEOUT'
        | 'IMPORT_DUPLICATE_HIGH_SCORE'
        | 'IMPORT_DUPLICATE_LOW_SCORE'
        | 'DOCUMENT_IMPORT_SOURCE_MAX_BYTES'
        | 'IMPORT_PDF_EXTRACTION_TIMEOUT'
        | 'IMPORT_PDF_MAX_PAGES'
        | 'IMPORT_PDF_MAX_TEXT_ITEMS'
        | 'IMPORT_PDF_MAX_TEXT_CHARS'
        | 'IMPORT_PDF_WORKER_MAX_OLD_MB'
        | 'IMPORT_PDF_MIN_PAGE_TEXT_CHARS'
      >
    > &
    Partial<Pick<WorkerConfig, 'IMPORT_STAGING_RETENTION'>> &
    ForecastingConfig &
    Parameters<typeof parseFxProviderSettings>[0];
  readonly outbox?: OutboxWriter;
  /** Runtime de DOCUMENTS (se crea después; IMPORTS lo consulta de forma diferida). */
  readonly documentsRef?: DocumentsRef;
  /** Conexiones con proveedores (add-banking-providers); sin ellas el módulo queda deshabilitado. */
  readonly banking?: BankingRuntimeOptions;
  /**
   * Aviso de gastos atípicos (add-spending-anomaly-detection): solo el worker lo cablea, con el puerto de entrega directa de
   * NOTIFICATIONS; la API nunca ejecuta la detección.
   */
  readonly notificationIntake?: Pick<NotificationIntakePort, 'notify'>;
}) {
  const writer = input.outbox ?? new PgOutboxWriter(eventSchemaRegistry());
  // IDENTITY según el actor: la API lee el workspace con la membresía del usuario de la petición; el job y los
  // consumidores del worker (actor de proceso o sin contexto; `pf_worker` no ve `iam.workspace` por membresía) usan el
  // directorio de workspaces. Los comandos que DEBT ejecuta en el worker pasan por el puerto público de COMMITMENTS
  // (y este por el calendario de PLANNING), así que también deben resolverlo sin usuario (PF002 "user context not set").
  const requestCalendar = identityWorkspaceCalendar(input.pool);
  const directoryCalendar = identityWorkspaceCalendarDirectory(input.pool);
  const requestSettings = identityWorkspaceSettings(input.pool);
  const directorySettings = identityWorkspaceSettingsDirectory(input.pool);
  const isUser = () => currentRequestContext()?.actor?.type === 'USER';
  const requestReserve = identityWorkspaceSettingsQuery(input.pool);
  const directoryReserve = identityWorkspaceReserveDirectory(input.pool);
  const actorCalendar: WorkspaceCalendarQuery = {
    calendarOf: (workspaceId) =>
      isUser() ? requestCalendar.calendarOf(workspaceId) : directoryCalendar.calendarOf(workspaceId),
  };
  const actorSettings: typeof requestSettings = {
    settingsOf: (workspaceId) =>
      isUser() ? requestSettings.settingsOf(workspaceId) : directorySettings.settingsOf(workspaceId),
  };
  // docs/31 D53: la ventana de vigencia de las tasas de valoración y de referencia es un ajuste de REPORTING
  // (`REPORTING_RATE_VALIDITY_WINDOW`, 7 d por defecto); FX la recibe de aquí y la aplica sin cambiar su semántica.
  const rateValidityWindowDays =
    input.config.REPORTING_RATE_VALIDITY_WINDOW ?? DEFAULT_RATE_VALIDITY_WINDOW_DAYS;
  // CLASSIFICATION (add-classification): provisión síncrona de categorías al crear workspaces (design §6) + API.
  // La sugerencia `LAST_USED` lee el historial de TRANSACTIONS, que se compone después (depende del validador de
  // CLASSIFICATION): referencia diferida a su query pública.
  const deferred: {
    categoryUsage?: CounterpartyCategoryUsageQuery;
    periods?: PeriodQuery;
    closingSnapshots?: ClosingSnapshotQuery;
    budgetVsActual?: BudgetVsActualQuery;
    commitments?: CommitmentsRuntime;
    goals?: GoalsRuntime;
    debt?: DebtRuntime;
    cards?: CardsRuntime;
    accounts?: AccountsRuntime;
    rules?: RulesRuntime;
    forecasting?: ForecastingRuntime;
  } = {};
  // Fusión de categorías y contrapartes (add-category-and-counterparty-merge): CLASSIFICATION define el puerto y cada
  // contexto dueño de una referencia lo implementa. La lista se llena (en orden fijo) cuando todos están compuestos; los
  // periodos cerrados se leen del catálogo público de PLANNING (referencia diferida, como `categoryUsage`).
  const mergeParticipants: ClassificationMergeParticipant[] = [];
  const classification = createClassificationRuntime({
    pool: input.pool,
    clock: input.clock,
    outbox: classificationOutbox(writer),
    audit: input.audit,
    lifecycle: input.lifecycle,
    lifecycleQuery: input.lifecycleQuery,
    locales: identityUserLocales(input.pool),
    lastCategoryUsed: {
      lastCategoryUsed: (query) => deferred.categoryUsage?.lastCategoryUsed(query) ?? Promise.resolve(null),
    },
    closedPeriods: {
      closedRanges: async (workspaceId) =>
        (
          await (deferred.periods?.listPeriods({ workspaceId, statuses: ['CLOSED'] }) ?? Promise.resolve([]))
        ).map((p) => ({ from: p.periodStart, to: p.periodEnd })),
    },
    mergeParticipants,
  });
  // FX (add-manual-conversions): catálogo, tasas manuales y pricing de conversiones; moneda de reporte de IDENTITY.
  const fx = createFxRuntime({
    pool: input.pool,
    clock: input.clock,
    audit: input.audit,
    lifecycle: input.lifecycle,
    lifecycleQuery: input.lifecycleQuery,
    outbox: classificationOutbox(writer),
    // Seg�n el actor (fix-worker-user-context): el consumidor de tarjetas y el job diario del worker valoran sin usuario.
    workspaces: actorSettings,
    // add-market-rate-providers: roles, obsolescencia y umbral de anomalía (la API nunca llama a un provider).
    providers: parseFxProviderSettings(input.config),
    windowDays: rateValidityWindowDays,
    // add-exchange-house-rate-providers: el estado de providers informa el soporte en tasas de las instituciones
    // adoptadas (ACCOUNTS se compone después: referencia diferida a su consulta pública).
    institutionSupport: {
      adoptedRatesSupport: (workspaceId) =>
        deferred.accounts?.institutionSupport.adoptedRatesSupport(workspaceId) ?? Promise.resolve([]),
    },
  });
  // ACCOUNTS (add-accounts-management).
  const { accounts, ledger } = accountsRuntime({
    pool: input.pool,
    clock: input.clock,
    audit: input.audit,
    lifecycle: input.lifecycle,
    lifecycleQuery: input.lifecycleQuery,
    logger: input.logger,
    defaultTimeZone: input.config.APP_TIMEZONE,
    outbox: writer,
    // Equivalente en moneda base con el puerto público de valoración de FX (misma semántica que Reporting).
    valuation: { rates: fx.valuation, workspaces: actorSettings },
    // docs/31 D45: la moneda de una cuenta debe estar habilitada en el workspace (`fx.workspace_currency`).
    workspaceCurrencies: fx.valuation,
    // add-custom-fields: valores de custom fields de cuenta validados por CLASSIFICATION.
    customFields: accountCustomFields(classification.validator),
    // add-exchange-house-rate-providers: catálogo de referencia de instituciones (ruta configurable, sin hardcodear).
    catalog: institutionCatalogReader(input.config),
  });
  deferred.accounts = accounts;
  // TRANSACTIONS (add-transaction-recording): ledger/accounts/classification/fx vía sus puertos públicos.
  const transactions = createTransactionsRuntime({
    ...(input.batchTimer ? { batchTimer: input.batchTimer } : {}),
    pool: input.pool,
    clock: input.clock,
    audit: input.audit,
    lifecycle: input.lifecycle,
    lifecycleQuery: input.lifecycleQuery,
    history: input.history,
    outbox: classificationOutbox(writer),
    ledger: ledger.posting,
    accounts: accounts.query,
    classification: classification.validator,
    lookup: classification.lookup,
    fx: fx.pricing,
    // add-reconciliation: saldo inicial (LEDGER) y "hoy" en la zona horaria del workspace (RISK-020).
    openingBalance: ledger.openingBalance,
    calendar: workspaceCalendar(input.pool, input.clock, input.config.APP_TIMEZONE),
    // add-rule-engine decisión 5: reglas de la creación manual por el puerto público de RULES (se compone después).
    ruleSuggestions: {
      suggest: async ({ workspaceId, subject }) => {
        const rules = deferred.rules;
        if (!rules) return null;
        const [outcome] = await rules.evaluation.evaluate({
          workspaceId,
          trigger: 'MANUAL_CREATE',
          mode: 'FILL_EMPTY',
          subjects: [subject],
        });
        return outcome ?? null;
      },
    },
  });
  deferred.categoryUsage = transactions.categoryUsage;
  // RULES (add-rule-engine): reglas de clasificación. Solo contratos públicos de CLASSIFICATION y TRANSACTIONS; sin
  // consumidores de eventos ni colas nuevas (D249, presupuesto de conexiones).
  const rulesCounters = otelCounters('@pf/rules');
  const rules = createRulesRuntime({
    pool: input.pool,
    clock: input.clock,
    audit: input.audit,
    validator: classification.validator,
    categories: classification.categories,
    counterparties: classification.counterparties,
    subjects: transactions.classificationSubjects,
    classifier: transactions.ruleClassification,
    coverage: transactions.classificationCoverage,
    calendar: workspaceCalendar(input.pool, input.clock, input.config.APP_TIMEZONE),
    settings: rulesSettingsFrom(input.config),
    metrics: rulesCounters,
    categoryMerge: classification.categoryMerge,
  });
  deferred.rules = rules;
  // REPORTING (add-basic-dashboard): lectura directa de la fuente de verdad vía contratos públicos.
  const reportingHistograms = otelHistograms('@pf/reporting');
  const reporting = createReportingRuntime({
    pool: input.pool,
    clock: input.clock,
    // La API lee el workspace con la membresía del usuario; el job y el digest del worker, con el directorio.
    workspaces: actorSettings,
    accounts: accounts.catalog,
    balances: ledger.accountBalances,
    flows: transactions.flows,
    categories: classification.categories,
    rates: fx.valuation,
    // add-conversion-cost-analysis: análisis de costo de conversiones por contratos públicos (D245).
    counterparties: classification.counterparties,
    conversions: transactions.conversionDetails,
    quoteSide: fx.quoteSide,
    financialCalendar: actorCalendar,
    balanceHistory: ledger.accountBalanceHistory,
    // add-net-worth-evolution: PLANNING depende de REPORTING (cifras de cierre), así que sus consultas públicas
    // (`PeriodQuery`, `ClosingSnapshotQuery`) se enlazan tras componerlo.
    periods: {
      listPeriods: (query) => deferred.periods?.listPeriods(query) ?? Promise.resolve([]),
    },
    snapshots: {
      listCurrent: (query) => deferred.closingSnapshots?.listCurrent(query) ?? Promise.resolve([]),
    },
    // add-upcoming-payments: COMMITMENTS se compone después de REPORTING (usa el catálogo de periodos de PLANNING), así
    // que sus consultas públicas se enlazan tras componerlo. Lectura directa en la misma transacción (docs/35 D117).
    commitments: {
      listUpcoming: (query) => deferred.commitments?.upcoming.listUpcoming(query) ?? Promise.resolve([]),
      getForRange: (query) =>
        deferred.commitments?.committed.getForRange(query) ??
        Promise.resolve({
          fromCommitments: [],
          fromPending: [],
          withoutAmountCount: 0,
          overdueBefore: { count: 0, amounts: [] },
        }),
      listResolvedOutflows: (query) =>
        deferred.commitments?.resolved.listResolvedOutflows(query) ?? Promise.resolve([]),
      hasActiveDefinitions: (query) =>
        deferred.commitments?.stats.hasActiveDefinitions(query) ?? Promise.resolve(false),
      // add-cash-flow-forecast (S1): ocurrencias de todos los tipos para el calendario de flujo de caja.
      listForCashFlow: (query) =>
        deferred.commitments?.upcoming.listForCashFlow(query) ??
        Promise.resolve({ items: [], generatedThrough: '9999-12-31' }),
    },
    pending: transactions.pending,
    // add-predicted-cash-flow-band: FORECAST se compone después de REPORTING (usa COMMITMENTS y DEBT); el pronóstico
    // vigente y el gasto líquido ya hecho se leen por sus contratos públicos con resolución tardía. Sin FORECAST
    // compuesto, el calendario informa que no hay pronóstico.
    forecast: {
      getLatest: (query) =>
        deferred.forecasting?.queries.getLatest(query) ??
        Promise.resolve({
          status: 'DISABLED' as const,
          stale: false,
          lastAttempt: null,
          run: null,
          reportingCurrency: '',
          generatedAt: null,
          series: [],
          disclaimerKey: '',
          meta: { conversion: null },
        }),
      spentBetween: (query) => deferred.forecasting?.queries.spentBetween(query) ?? Promise.resolve([]),
    },
    // add-savings-goals: Q9 y aportes netos a metas del mes (GOALS se compone después de REPORTING).
    goalSummary: {
      listForHome: (query) =>
        deferred.goals?.queries.listForHome(query) ??
        Promise.resolve({ items: [], moreCount: 0, goalCount: 0, ratesUsed: [] }),
    },
    goalFlows: {
      netForRange: (query) => deferred.goals?.queries.netForRange(query) ?? Promise.resolve([]),
    },
    // add-spendable-amount: Q5 compone COMMITMENTS, GOALS, IDENTITY y PLANNING por sus contratos públicos (los que se
    // componen después de REPORTING se enlazan con resolución tardía).
    spendable: {
      commitments: {
        listForSpendable: (query) =>
          deferred.commitments?.committed.listForSpendable(query) ??
          Promise.resolve({ items: [], withoutAmountCount: 0 }),
        // add-cash-flow-forecast: el próximo ingreso esperado del modo "hasta el próximo ingreso" (S1).
        listForCashFlow: (query) =>
          deferred.commitments?.upcoming.listForCashFlow(query) ??
          Promise.resolve({ items: [], generatedThrough: '9999-12-31' }),
      },
      reservations: {
        getReservedByAccount: (query) =>
          deferred.goals?.queries.getReservedByAccount(query) ?? Promise.resolve([]),
      },
      goalPlans: {
        getForPeriod: (query) => deferred.goals?.queries.getForPeriod(query) ?? Promise.resolve([]),
      },
      // La API lee la reserva con la membresía del usuario; el job y el digest del worker, con el rol de directorio.
      minimumReserve: {
        getMinimumLiquidityReserve: (query) =>
          isUser()
            ? requestReserve.getMinimumLiquidityReserve(query)
            : directoryReserve.getMinimumLiquidityReserve(query),
      },
      budgets: {
        getForPeriod: (query) => deferred.budgetVsActual?.getForPeriod(query) ?? Promise.resolve(null),
      },
    },
    metrics: {
      observe: (name, value, attributes) => reportingHistograms.record(name, value, attributes ?? {}),
    },
    rateValidityWindowDays,
    // add-financial-reports: reportes por contratos públicos (sin read models ni consumidores nuevos, D361).
    portions: transactions.portions,
    accountFlows: ledger.accountSetFlow,
    activity: ledger.activityRange,
    budgets: {
      getForPeriod: (query) => deferred.budgetVsActual?.getForPeriod(query) ?? Promise.resolve(null),
    },
    reconciliationMarks: transactions.reconciliationMarks,
    // add-budget-overrun-risk: riesgo de exceder cada línea del plan. PLANNING y COMMITMENTS se componen después de
    // REPORTING (resolución tardía); el pronóstico sale de `forecast` (deshabilitado = solo el ritmo del periodo).
    budgetRisk: {
      enabled: input.config.REPORTING_BUDGET_RISK_ENABLED ?? true,
      minElapsedDays: input.config.REPORTING_BUDGET_RISK_MIN_ELAPSED_DAYS ?? 7,
      budgets: {
        getForPeriod: async (query) => {
          const plan = await deferred.budgetVsActual?.getForPeriod(query);
          return plan
            ? {
                budgetId: plan.budgetId,
                currency: plan.currency,
                lines: plan.lines.map((l) => ({
                  budgetLineId: l.budgetLineId,
                  target: l.target,
                  nature: l.nature,
                  kind: l.kind,
                  reference: l.reference,
                  actual: l.actual,
                  actualComplete: l.actualComplete,
                })),
              }
            : null;
        },
      },
      listResolved: (query) => deferred.commitments?.resolved.listResolved(query) ?? Promise.resolve([]),
    },
    // add-cash-flow-forecast: cada cambio de los ajustes del disponible se audita con los valores anterior y nuevo.
    settingsAudit: {
      updated: async (entry) => {
        await input.audit.append({
          workspaceId: entry.workspaceId,
          action: 'reporting.spendable_settings.updated',
          aggregateType: 'SpendableSettings',
          aggregateId: entry.workspaceId,
          aggregateVersion: entry.version,
          actor: { type: 'USER' as const, userId: entry.userId },
          changes: entry.changes.map((c) => ({ field: c.field, before: c.before, after: c.after })),
        });
      },
    },
    // add-financial-reports-extended: historial de metas, pagos y cartera de deudas, costos recurrentes y eventos de
    // suscripciones por contratos públicos (GOALS, DEBT y COMMITMENTS se componen después de REPORTING).
    extended: {
      goals: { monthly: (query) => deferred.goals?.queries.monthly(query) ?? Promise.resolve([]) },
      debtHistory: { monthly: (query) => deferred.debt?.queries.monthly(query) ?? Promise.resolve([]) },
      portfolio: {
        listLoans: (query) => deferred.debt?.queries.listLoans(query) ?? Promise.resolve([]),
        listCards: (query) => deferred.cards?.queries.listCards(query) ?? Promise.resolve([]),
      },
      recurring: {
        listCosts: (query) => deferred.commitments?.recurringCosts.listCosts(query) ?? Promise.resolve([]),
      },
      subscriptions: {
        listEvents: (query) =>
          deferred.commitments?.subscriptionHistory.listEvents(query) ?? Promise.resolve([]),
      },
    },
    // add-forecast-accuracy: el reporte 16 lee la evaluación de FORECAST (se compone después de REPORTING).
    forecastAccuracy: () => deferred.forecasting?.accuracy,
    // La exportación de un reporte se audita sin su contenido: reporte, filtros (texto JSON) y cantidad de filas.
    reportAudit: {
      exported: async (entry) => {
        await input.audit.append({
          workspaceId: entry.workspaceId,
          action: 'reporting.report.exported',
          aggregateType: 'ReportExport',
          aggregateId: randomUUID(),
          aggregateVersion: null,
          ...(entry.userId ? { actor: { type: 'USER' as const, userId: entry.userId } } : {}),
          changes: [
            { field: 'reportId', before: null, after: entry.reportId },
            { field: 'filters', before: null, after: entry.filters },
            { field: 'rowCount', before: null, after: entry.rowCount },
          ],
        });
      },
    },
  });
  // PLANNING (add-financial-periods): periodos financieros; calendario del workspace (IDENTITY, membresía del usuario)
  // y rango de actividad del ledger en la unidad de trabajo del comando.
  const planning = createPlanningRuntime({
    pool: input.pool,
    clock: input.clock,
    audit: input.audit,
    lifecycle: input.lifecycle,
    outbox: classificationOutbox(writer),
    calendar: actorCalendar,
    activity: ledger.activityRange,
    ...(input.config.PLANNING_PERIOD_LOOKAHEAD ? { lookahead: input.config.PLANNING_PERIOD_LOOKAHEAD } : {}),
    // add-budgets: presupuesto vs real desde la fuente de verdad, con la misma valoración y ventana que el Home.
    budgets: {
      flows: transactions.flows,
      catalog: classification.categories,
      rates: fx.valuation,
      rateValidityWindowDays,
      settings: identityWorkspaceSettings(input.pool),
      history: input.history,
      // add-historical-budgets: parámetros de la sugerencia desde el historial (valores por omisión de la spec).
      suggestions: {
        defaultPeriods: input.config.PLANNING_HISTORY_DEFAULT_PERIODS ?? 6,
        maxPeriods: input.config.PLANNING_HISTORY_MAX_PERIODS ?? 12,
        minValidRatio: input.config.PLANNING_HISTORY_MIN_VALID_RATIO ?? 0.5,
        outlierMinSample: input.config.PLANNING_HISTORY_OUTLIER_MIN_SAMPLE ?? 4,
        outlierIqrFactor: input.config.PLANNING_HISTORY_OUTLIER_IQR_FACTOR ?? 1.5,
      },
      // add-savings-goals: sección de solo lectura "Aportes a metas" (GOALS se compone después de PLANNING).
      goalPlans: {
        getForPeriod: (query) => deferred.goals?.queries.getForPeriod(query) ?? Promise.resolve([]),
      },
    },
    // add-month-closing: checklist, bloqueo del ledger y snapshot sobre los puertos públicos de cada contexto.
    closing: {
      settings: identityWorkspaceSettings(input.pool),
      lock: ledger.periodLock,
      ledger: ledger.posting,
      accounts: accounts.catalog,
      balances: ledger.accountBalances,
      closing: transactions.closing,
      reconciliation: transactions.reconciliationStatus,
      flows: reporting.periodFlows,
      netWorth: reporting.netWorth,
      lifecycleQuery: input.lifecycleQuery,
    },
  });
  // NOTIFY (add-alerts): bandeja in-app y preferencias; los nombres vigentes vienen de CLASSIFICATION y el idioma del
  // perfil del usuario de IDENTITY (el texto se compone al leer).
  const notifications = createNotificationsApiRuntime({
    pool: input.pool,
    clock: input.clock,
    audit: input.audit,
    catalog: classification.categories,
    locales: identityUserLocaleTags(input.pool),
  });
  deferred.periods = planning.periodQuery;
  if (planning.budgets) deferred.budgetVsActual = planning.budgets.vsActual;
  if (planning.closing) deferred.closingSnapshots = planning.closing.snapshots;
  // COMMITMENTS (add-recurrence-engine): no importa `@pf/planning/contracts` (evita un ciclo cuando Planning consuma
  // compromisos); el adapter del periodo vive aquí, en la composición.
  const commitments = createCommitmentsRuntime({
    pool: input.pool,
    clock: input.clock,
    audit: input.audit,
    lifecycle: input.lifecycle,
    lifecycleQuery: input.lifecycleQuery,
    outbox: classificationOutbox(writer),
    calendar: actorCalendar,
    settings: actorSettings,
    periods: financialPeriodPort(planning.periodQuery),
    accounts: accounts.query,
    accountCatalog: accounts.catalog,
    classification: classification.validator,
    rates: fx.valuation,
    transactions: transactions.recurring,
    links: transactions.links,
    pending: transactions.pending,
    counterpartyNames: counterpartyNamesOf(classification.counterparties),
    ...(input.config.COMMITMENTS_HORIZON_DAYS ? { horizonDays: input.config.COMMITMENTS_HORIZON_DAYS } : {}),
    rateValidityWindowDays,
    counters: otelCounters('@pf/commitments'),
    histograms: otelHistograms('@pf/commitments'),
  });
  deferred.commitments = commitments;
  // DEBT (add-loans): préstamos. Solo contratos públicos: TRANSACTIONS (`LoanTransactionsPort`), COMMITMENTS
  // (`RecurringDefinitionPort`), ACCOUNTS (`AccountProvisioningPort`), LEDGER, CLASSIFICATION e IDENTITY.
  const debt = createDebtRuntime({
    pool: input.pool,
    clock: input.clock,
    audit: input.audit,
    lifecycle: input.lifecycle,
    lifecycleQuery: input.lifecycleQuery,
    outbox: classificationOutbox(writer),
    calendar: identityWorkspaceCalendar(input.pool),
    accounts: accounts.query,
    accountCatalog: accounts.catalog,
    provisioning: accounts.provisioning,
    balances: ledger.accountBalances,
    classification: classification.validator,
    counterparties: classification.counterparties,
    transactions: transactions.loans,
    recurring: commitments.recurringDefinitions,
  });
  deferred.debt = debt;
  // DEBT (add-credit-cards): tarjetas de crédito sobre los mismos contratos públicos (movimientos por cuenta de
  // TRANSACTIONS, saldos históricos del ledger, valoración de FX y el puerto de definiciones administradas).
  const cards = createCardsRuntime({
    pool: input.pool,
    clock: input.clock,
    audit: input.audit,
    outbox: classificationOutbox(writer),
    calendar: actorCalendar,
    accounts: accounts.query,
    accountCatalog: accounts.catalog,
    balanceHistory: ledger.accountBalanceHistory,
    movements: transactions.movements,
    cardCharges: transactions.cardCharges,
    openingEntries: ledger.openingEntries,
    pending: transactions.pending,
    links: transactions.links,
    recurring: commitments.recurringDefinitions,
    recurringQuery: commitments.recurringDefinitionQuery,
    rates: fx.valuation,
    rateValidityWindowDays,
    counters: otelCounters('@pf/debt'),
  });
  deferred.cards = cards;
  // DEBT (add-debt-summary): resumen de deudas de solo lectura sobre `LoanPortfolioQuery` y `CardPortfolioQuery` del
  // propio contexto y los contratos públicos de ACCOUNTS, LEDGER, TRANSACTIONS, CLASSIFICATION, FX e IDENTITY.
  const debtSummary = createDebtSummaryRuntime({
    pool: input.pool,
    clock: input.clock,
    workspaces: identityWorkspaceSettings(input.pool),
    accountCatalog: accounts.catalog,
    balances: ledger.accountBalances,
    flows: transactions.flows,
    movements: transactions.movements,
    categories: classification.categories,
    rates: fx.valuation,
    loans: debt.queries,
    cards: cards.queries,
    rateValidityWindowDays,
  });
  // GOALS (add-savings-goals): metas de ahorro. Solo contratos públicos: TRANSACTIONS (`GoalTransferPort`,
  // `TransactionLinkQuery`), COMMITMENTS (`RecurringDefinitionPort`), ACCOUNTS, LEDGER, FX e IDENTITY.
  const goals = createGoalsRuntime({
    pool: input.pool,
    clock: input.clock,
    audit: input.audit,
    lifecycle: input.lifecycle,
    lifecycleQuery: input.lifecycleQuery,
    outbox: classificationOutbox(writer),
    calendar: actorCalendar,
    accountCatalog: accounts.catalog,
    balances: ledger.accountBalances,
    rates: fx.valuation,
    transfers: transactions.goals,
    links: transactions.links,
    recurring: commitments.recurringDefinitions,
    rateValidityWindowDays,
  });
  deferred.goals = goals;
  // FORECAST (add-ml-forecasting-service): corridas de pronóstico. Solo contratos públicos de IDENTITY, TRANSACTIONS,
  // CLASSIFICATION y FX; sin consumidores de eventos ni conexiones nuevas (D249). Solo el worker llama al servicio.
  const forecasting = createForecastingRuntime({
    pool: input.pool,
    clock: input.clock,
    audit: input.audit,
    lifecycle: input.lifecycle,
    lifecycleQuery: input.lifecycleQuery,
    outbox: classificationOutbox(writer),
    // D496: la historia de una categoría fusionada cuenta como la de su destino en las series y los gastos atípicos.
    categoryMerge: classification.categoryMerge,
    workspaces: identityActiveWorkspaces(input.pool),
    ...forecastingReadPorts({
      calendar: actorCalendar,
      settings: actorSettings,
      flows: transactions.flows,
      categories: classification.categories,
      rates: fx.valuation,
      accounts: accounts.catalog,
    }),
    ...forecastingKnownPorts({
      upcoming: commitments.queries,
      resolved: commitments.queries,
      loans: debt.queries,
    }),
    service: forecastingServiceClient(input.config),
    settings: forecastingSettingsFrom(input.config, rateValidityWindowDays),
    metrics: forecastingMetrics(),
    // Gastos atípicos (add-spending-anomaly-detection): líneas de gasto de TRANSACTIONS y ocurrencias resueltas de COMMITMENTS.
    anomalies: forecastingAnomalyPorts({
      expenseLines: transactions.expenseLines,
      resolved: commitments.queries,
      config: input.config,
      rateValidityWindowDays,
      ...(input.notificationIntake ? { intake: input.notificationIntake } : {}),
    }),
  });
  deferred.forecasting = forecasting;
  // IMPORTS (add-basic-csv-import): contratos públicos de TRANSACTIONS, ACCOUNTS, LEDGER y PLANNING; sin importar sus capas.
  const imports = createImportsRuntime({
    pool: input.pool,
    clock: input.clock,
    audit: input.audit,
    outbox: classificationOutbox(writer),
    calendar: identityWorkspaceCalendar(input.pool),
    accounts: accounts.query,
    balances: ledger.accountBalances,
    periods: planning.periodQuery,
    transactions: {
      imported: transactions.imported,
      duplicateCandidates: transactions.duplicateCandidates,
      statuses: transactions.statuses,
      importedConversions: transactions.importedConversions,
    },
    lifecycle: input.lifecycle,
    lifecycleQuery: input.lifecycleQuery,
    ...importsPortsFor({
      documents: input.documentsRef ?? {},
      commitments,
      classification: classification.validator,
      rules: rules.evaluation,
      categorySuggestions: rules.suggestionQuery,
      suggestionFeedback: rules.suggestionFeedback,
      counters: rulesCounters,
      accountCatalog: accounts.catalog,
    }),
    settings: importsSettingsFrom(input.config),
    ...(input.banking ? { banking: input.banking } : {}),
    systemCategories: feesCategoryPort(classification.queries),
  });
  // Orden fijo de la fusión: TRANSACTIONS, PLANNING, COMMITMENTS, RULES, REPORTING, DEBT e IMPORTS. Se aplican de a uno,
  // nunca en paralelo sobre el mismo cliente; la lista cerrada la verifica un test de arquitectura.
  mergeParticipants.push(
    transactionsMergeParticipant(input.lifecycle),
    planningMergeParticipant(),
    commitmentsMergeParticipant(),
    rules.mergeParticipant,
    reportingMergeParticipant(),
    debtMergeParticipant(),
    importsMergeParticipant(),
  );
  return {
    classification,
    fx,
    accounts,
    ledger,
    transactions,
    reporting,
    planning,
    notifications,
    commitments,
    imports,
    debt,
    cards,
    debtSummary,
    goals,
    rules,
    forecasting,
  };
}

/**
 * Contextos de negocio montados en `/api/v1`: IDENTITY (guard global de autenticación/autorización) y AUDIT
 * (`/audit-log`). Sin emisor OIDC (solo local/ci) no hay autenticación posible y no se monta ninguno.
 */
export function identityImports(input: {
  readonly config: ApiConfig;
  readonly pool: Pool;
  readonly conventions: ApiConventionsOptions;
  readonly logger: Logger;
  readonly jwt?: JwtVerifierOptions;
  /** Sustituye el `AuditPort` (tests de atomicidad con fallos inyectados). */
  readonly audit?: (port: AuditPort) => AuditPort;
  /** Sustituye el `LifecyclePort` (tests de atomicidad del registro de transición, TC-AUDIT-LIFECYCLE-002). */
  readonly lifecycle?: (port: LifecyclePort) => LifecyclePort;
  /** Sustituye el registrador de fallos de autorización (tests de que una falla de auditoría no cambia el 403). */
  readonly denials?: (port: AuthorizationDenialPort) => AuthorizationDenialPort;
  /** Cola de jobs (add-demo-data: `demo.load`/`demo.purge` encolados en la transacción del comando). */
  readonly queue?: JobQueue;
  /** Cliente S3 del proceso (add-workspace-export: bucket de exports). */
  readonly storage?: S3Client;
  /** Recibe el runtime de DOCUMENTS (la API verifica el llavero al arrancar). */
  readonly onDocuments?: (runtime: DocumentsRuntime | undefined) => void;
}): NonNullable<ModuleMetadata['imports']> {
  const jwt = input.jwt ?? jwtOptionsFromConfig(input.config, input.logger);
  if (!jwt) {
    input.logger.warn(
      'OIDC_ISSUER_URL ausente: rutas /api/v1/me, /api/v1/workspaces y /audit-log no montadas (solo local/ci)',
    );
    return [];
  }
  const audit = auditRuntime(input);
  const auditPort = input.audit ? input.audit(audit.port) : audit.port;
  // Recorrido (add-lifecycle-timeline): auditoría (posiblemente envuelta) + transición en la misma unidad de trabajo.
  const lifecyclePort = input.lifecycle
    ? input.lifecycle(audit.lifecycleFor(auditPort))
    : audit.lifecycleFor(auditPort);
  // DOCUMENTS se crea después que IMPORTS: este puntero diferido le da acceso a sus contratos.
  const documentsRef: DocumentsRef = {};
  const {
    classification,
    fx,
    accounts,
    ledger,
    transactions,
    reporting,
    planning,
    notifications,
    commitments,
    imports,
    debt,
    cards,
    debtSummary,
    goals,
    rules,
    forecasting,
  } = financeRuntimes({
    pool: input.pool,
    clock: input.conventions.clock,
    audit: auditPort,
    lifecycle: lifecyclePort,
    lifecycleQuery: audit.lifecycleQuery,
    history: audit.history,
    logger: input.logger,
    config: input.config,
    documentsRef,
    // La API cifra con la clave pública; NO lee las privadas (solo el worker puede descifrar).
    banking: bankingOptionsFrom(input.config, input.queue, false),
  });
  // DOCUMENTS (add-document-attachments): sin DOCUMENT_ENCRYPTION_KEYS o sin cliente S3 queda deshabilitado (503).
  const documents = input.storage
    ? documentsRuntimeFor({
        config: input.config,
        pool: input.pool,
        clock: input.conventions.clock,
        storage: input.storage,
        audit: auditPort,
        lifecycle: lifecyclePort,
        lifecycleQuery: audit.lifecycleQuery,
        outbox: classificationOutbox(),
        // Restauración del archivo de contenidos del export: el job se encola en la transacción del comando.
        ...(input.queue ? { restoreJobs: documentsRestoreJobsPort(input.queue) } : {}),
      })
    : undefined;
  documentsRef.current = documents;
  input.onDocuments?.(documents);
  const reauthPolicy = new RecentAuthPolicy(input.config.REAUTH_MAX_AGE);
  return [
    IdentityModule.register({
      pool: input.pool,
      clock: input.conventions.clock,
      conventions: input.conventions,
      jwt,
      defaults: {
        baseCurrency: input.config.APP_REPORTING_CURRENCY,
        timeZone: input.config.APP_TIMEZONE,
        locale: input.config.APP_DEFAULT_LOCALE,
        personalWorkspaceName: 'Personal',
      },
      outbox: outboxPort(),
      audit: auditPort,
      // add-global-audit-view: el guard audita INSUFFICIENT_ROLE / WORKSPACE_ACCESS_DENIED (docs/33 D106).
      denials: input.denials ? input.denials(audit.denials) : audit.denials,
      // Provisión síncrona en la transacción de CreateWorkspace: categorías (classification) y monedas (fx).
      onWorkspaceCreated: workspaceCreatedHook({ classification, fx }),
      // add-demo-data: "Cargar/Limpiar datos de demostración" (DEMO_DATA_ENABLED, docs/31 D41).
      ...(input.queue ? { demo: demoDataOptions(input.config, input.queue) } : {}),
      // add-workspace-export: exportar/importar el workspace (sin EXPORT_ENCRYPTION_KEYS ⇒ deshabilitado, 503).
      ...(input.queue && input.storage
        ? (() => {
            const portability = portabilityOptions({
              storage: input.storage,
              bucket: input.config.OBJECT_STORAGE_EXPORTS_BUCKET,
              keys: input.config.EXPORT_ENCRYPTION_KEYS,
              activeKeyId: input.config.EXPORT_ENCRYPTION_ACTIVE_KEY_ID,
              retentionMs: input.config.EXPORT_RETENTION,
              reauthMaxAgeMs: input.config.REAUTH_MAX_AGE,
              maxImportBytes: input.config.WORKSPACE_IMPORT_MAX_BYTES,
              queue: input.queue,
              ...(documents ? { contents: documents.contents } : {}),
            });
            return portability ? { portability } : {};
          })()
        : {}),
    }),
    AuditModule.register({
      runtime: audit,
      conventions: input.conventions,
      // docs/31 D52: exportación CSV/PDF del recorrido con la consulta de cada contexto dueño.
      lifecycleExport: lifecycleExportLoaders({
        transactions,
        accounts,
        fx,
        classification,
        planning,
        commitments,
        debt,
        goals,
      }),
    }),
    ClassificationModule.register({ runtime: classification, conventions: input.conventions }),
    // ACCOUNTS — openspec add-accounts-management.
    ...accountsImports({ runtime: accounts, conventions: input.conventions }),
    // LEDGER: solo la vista técnica de balance de comprobación (add-ledger-core 6.3, docs/31 D44).
    LedgerHttpModule.register({ balances: ledger.balances, conventions: input.conventions }),
    TransactionsModule.register({
      runtime: transactions,
      conventions: input.conventions,
      // add-rule-engine: nombre y estado de las reglas que clasificaron (las archivadas se siguen resolviendo).
      ruleNames: { names: (workspaceId, ids) => rules.queries.names(workspaceId, ids) },
    }),
    FxModule.register({ runtime: fx, conventions: input.conventions }),
    ReportingModule.register({ runtime: reporting, conventions: input.conventions }),
    // PLANNING — openspec add-financial-periods (Phase 2).
    PlanningModule.register({ runtime: planning, conventions: input.conventions }),
    // NOTIFY — openspec add-alerts (Phase 2): `/notifications*` y `/notification-preferences`.
    NotificationsModule.register({ runtime: notifications, conventions: input.conventions }),
    // COMMITMENTS — openspec add-recurrence-engine (Phase 3): `/recurring*`.
    CommitmentsModule.register({ runtime: commitments, conventions: input.conventions }),
    // IMPORTS — openspec add-basic-csv-import (Phase 3): `/imports*`.
    ImportsModule.register({ runtime: imports, conventions: input.conventions }),
    // DEBT — openspec add-loans, add-credit-cards y add-debt-summary (Phase 4): `/loans*`, `/credit-cards*`, `/debts/summary`.
    DebtModule.register({ runtime: debt, cards, summary: debtSummary, conventions: input.conventions }),
    // GOALS — openspec add-savings-goals (Phase 4): `/goals*`.
    GoalsModule.register({ runtime: goals, conventions: input.conventions }),
    // FORECAST — openspec add-ml-forecasting-service (Phase 8): `/forecasts*`.
    ForecastingModule.register({ runtime: forecasting, conventions: input.conventions }),
    // DOCUMENTS — openspec add-document-attachments (Phase 6): `/documents*`.
    DocumentsModule.register({
      runtime: documents ?? disabledDocumentsRuntime(),
      conventions: input.conventions,
      reauth: (authTimeSeconds) => reauthPolicy.assertRecent(authTimeSeconds, input.conventions.clock.now()),
    }),
    // RULES — openspec add-rule-engine (Phase 6): `/rules*`.
    RulesModule.register({ runtime: rules, conventions: input.conventions }),
  ];
}

/**
 * Cargas del recorrido para su exportación CSV/PDF (docs/31 D52): cada una usa la MISMA consulta que el
 * `GET …/lifecycle` del contexto dueño (existencia en el workspace ⇒ 404 idéntico, RLS, estado actual). Las
 * transacciones agregan el monto y la comisión de cada revisión tal como los publica el contrato (`Money`).
 */
export function lifecycleExportLoaders(
  runtimes: Pick<
    ReturnType<typeof financeRuntimes>,
    'transactions' | 'accounts' | 'fx' | 'classification' | 'planning' | 'commitments' | 'debt' | 'goals'
  >,
): LifecycleExportLoaders {
  const { transactions, accounts, fx, classification, planning, commitments, debt, goals } = runtimes;
  return {
    // add-savings-goals (Phase 4): meta de ahorro de GOALS.
    SavingsGoal: async ({ userId, workspaceId, aggregateId }) => ({
      lifecycle: await goals.queries.lifecycle({ userId, workspaceId, goalId: aggregateId }),
      label: await goals.queries.nameOf(workspaceId, aggregateId),
    }),
    // add-loans (Phase 4): préstamo de DEBT.
    Loan: async ({ userId, workspaceId, aggregateId }) => {
      const loan = await debt.queries.get(workspaceId, aggregateId);
      return {
        lifecycle: await debt.queries.lifecycle({ userId, workspaceId, loanId: aggregateId }),
        label: loan.name,
      };
    },
    Transaction: async ({ userId, workspaceId, aggregateId }) => {
      const view = await transactions.service.transactionLifecycle({
        userId,
        workspaceId,
        transactionId: aggregateId,
      });
      const txn = await transactions.service.getTransaction(workspaceId, aggregateId);
      return {
        lifecycle: view.lifecycle,
        label: txn.description ?? null,
        revisions: view.revisions.map((r) => ({
          revision: r.revision,
          amount: r.amount.toJSON(),
          fee: r.fee?.toJSON() ?? null,
        })),
      };
    },
    Reconciliation: async ({ userId, workspaceId, aggregateId }) => {
      const view = await transactions.reconciliations.lifecycle({
        userId,
        workspaceId,
        reconciliationId: aggregateId,
      });
      return { lifecycle: view.lifecycle, label: view.reconciliation.statementDate };
    },
    FinancialPeriod: async ({ userId, workspaceId, aggregateId }) => {
      const closing = planning.closing;
      if (!closing) throw new Error('planning closing runtime is not composed');
      const period = await planning.queries.period(workspaceId, aggregateId);
      return {
        lifecycle: await closing.queries.lifecycle({ userId, workspaceId, periodId: aggregateId }),
        label: period.label,
      };
    },
    RecurringDefinition: async ({ userId, workspaceId, aggregateId }) => {
      const definition = await commitments.queries.getDefinition(workspaceId, aggregateId);
      return {
        lifecycle: await commitments.queries.definitionLifecycle({
          userId,
          workspaceId,
          definitionId: aggregateId,
        }),
        label: definition.name,
      };
    },
    Subscription: async ({ userId, workspaceId, aggregateId }) => {
      const subscription = await commitments.subscriptionQueries.get(workspaceId, aggregateId);
      return {
        lifecycle: await commitments.subscriptionQueries.lifecycle({
          userId,
          workspaceId,
          subscriptionId: aggregateId,
        }),
        label: subscription.name,
      };
    },
    RecurringOccurrence: async ({ userId, workspaceId, aggregateId }) => {
      const occurrence = await commitments.queries.getOccurrence(workspaceId, aggregateId);
      return {
        lifecycle: await commitments.queries.occurrenceLifecycle({
          userId,
          workspaceId,
          occurrenceId: aggregateId,
        }),
        label: `${occurrence.definitionName} ${occurrence.occurrenceDate}`,
      };
    },
    Account: async ({ userId, workspaceId, aggregateId }) => {
      const lifecycle = await accounts.accounts.accountLifecycle({
        userId,
        workspaceId,
        accountId: aggregateId,
      });
      const view = await accounts.accounts.getAccount(workspaceId, aggregateId);
      return { lifecycle, label: view.account.name };
    },
    ExchangeRate: async ({ userId, workspaceId, aggregateId }) => ({
      lifecycle: await fx.service.rateLifecycle({ userId, workspaceId, rateId: aggregateId }),
    }),
    Category: async ({ userId, workspaceId, aggregateId }) => ({
      lifecycle: await classification.queries.lifecycleOf(userId, workspaceId, 'Category', aggregateId),
      label: (await classification.queries.getCategory(userId, workspaceId, aggregateId)).name,
    }),
    Counterparty: async ({ userId, workspaceId, aggregateId }) => ({
      lifecycle: await classification.queries.lifecycleOf(userId, workspaceId, 'Counterparty', aggregateId),
      label: (await classification.queries.getCounterparty(userId, workspaceId, aggregateId)).name,
    }),
  };
}

/** Ajustes `RULES_*` de RULES desde la configuración (los valores ausentes usan el default del runtime, D339). */
export function rulesSettingsFrom(
  config: Partial<
    Pick<
      ApiConfig,
      | 'RULES_MAX_PER_WORKSPACE'
      | 'RULES_DRY_RUN_MAX_DAYS'
      | 'RULES_DRY_RUN_MAX_TRANSACTIONS'
      | 'RULES_APPLY_MAX_ITEMS'
      | 'RULES_SUGGEST_WINDOW_DAYS'
      | 'RULES_SUGGEST_MAX_WINDOW_DAYS'
      | 'RULES_SUGGEST_MIN_SUPPORT'
      | 'RULES_SUGGEST_MIN_CONFIDENCE'
      | 'RULES_SUGGEST_HIGH_CONFIDENCE'
      | 'RULES_SUGGEST_HIGH_MIN_SUPPORT'
      | 'RULES_SUGGEST_MAX_EVIDENCE'
      | 'RULES_SUGGEST_MAX_RESULTS'
      | 'RULES_CATEGORY_SUGGEST_ENABLED'
      | 'RULES_CATEGORY_SUGGEST_WINDOW_DAYS'
      | 'RULES_CATEGORY_SUGGEST_MAX_EVIDENCE'
      | 'RULES_CATEGORY_SUGGEST_MIN_SUPPORT'
      | 'RULES_CATEGORY_SUGGEST_MIN_CONFIDENCE'
      | 'RULES_CATEGORY_SUGGEST_CACHE_TTL_SECONDS'
    >
  >,
) {
  return {
    ...(config.RULES_MAX_PER_WORKSPACE ? { maxRules: config.RULES_MAX_PER_WORKSPACE } : {}),
    ...(config.RULES_DRY_RUN_MAX_DAYS ? { dryRunMaxDays: config.RULES_DRY_RUN_MAX_DAYS } : {}),
    ...(config.RULES_DRY_RUN_MAX_TRANSACTIONS
      ? { dryRunMaxTransactions: config.RULES_DRY_RUN_MAX_TRANSACTIONS }
      : {}),
    ...(config.RULES_APPLY_MAX_ITEMS ? { applyMaxItems: config.RULES_APPLY_MAX_ITEMS } : {}),
    suggest: {
      ...(config.RULES_SUGGEST_WINDOW_DAYS ? { windowDays: config.RULES_SUGGEST_WINDOW_DAYS } : {}),
      ...(config.RULES_SUGGEST_MAX_WINDOW_DAYS
        ? { maxWindowDays: config.RULES_SUGGEST_MAX_WINDOW_DAYS }
        : {}),
      ...(config.RULES_SUGGEST_MIN_SUPPORT ? { minSupport: config.RULES_SUGGEST_MIN_SUPPORT } : {}),
      ...(config.RULES_SUGGEST_MIN_CONFIDENCE ? { minConfidence: config.RULES_SUGGEST_MIN_CONFIDENCE } : {}),
      ...(config.RULES_SUGGEST_HIGH_CONFIDENCE
        ? { highConfidence: config.RULES_SUGGEST_HIGH_CONFIDENCE }
        : {}),
      ...(config.RULES_SUGGEST_HIGH_MIN_SUPPORT
        ? { highMinSupport: config.RULES_SUGGEST_HIGH_MIN_SUPPORT }
        : {}),
      ...(config.RULES_SUGGEST_MAX_EVIDENCE ? { maxEvidence: config.RULES_SUGGEST_MAX_EVIDENCE } : {}),
      ...(config.RULES_SUGGEST_MAX_RESULTS ? { maxResults: config.RULES_SUGGEST_MAX_RESULTS } : {}),
    },
    categorySuggest: {
      ...(config.RULES_CATEGORY_SUGGEST_ENABLED !== undefined
        ? { enabled: config.RULES_CATEGORY_SUGGEST_ENABLED }
        : {}),
      ...(config.RULES_CATEGORY_SUGGEST_WINDOW_DAYS
        ? { windowDays: config.RULES_CATEGORY_SUGGEST_WINDOW_DAYS }
        : {}),
      ...(config.RULES_CATEGORY_SUGGEST_MAX_EVIDENCE
        ? { maxEvidence: config.RULES_CATEGORY_SUGGEST_MAX_EVIDENCE }
        : {}),
      ...(config.RULES_CATEGORY_SUGGEST_MIN_SUPPORT
        ? { minSupport: config.RULES_CATEGORY_SUGGEST_MIN_SUPPORT }
        : {}),
      ...(config.RULES_CATEGORY_SUGGEST_MIN_CONFIDENCE
        ? { minConfidence: config.RULES_CATEGORY_SUGGEST_MIN_CONFIDENCE }
        : {}),
      ...(config.RULES_CATEGORY_SUGGEST_CACHE_TTL_SECONDS
        ? { cacheTtlSeconds: config.RULES_CATEGORY_SUGGEST_CACHE_TTL_SECONDS }
        : {}),
    },
  };
}

/**
 * Ajustes `IMPORT_*` de IMPORTS desde la configuración (los valores ausentes usan el default del runtime; la ventana de
 * duplicados es la de `transactions/duplicate-detection`, no configurable).
 */
export function importsSettingsFrom(
  config: Partial<
    Pick<
      ApiConfig,
      | 'IMPORT_CSV_MAX_BYTES'
      | 'IMPORT_CSV_MAX_ROWS'
      | 'IMPORT_CSV_MAX_COLUMNS'
      | 'IMPORT_PERSIST_BATCH_SIZE'
      | 'IMPORT_REVIEW_TTL'
      | 'IMPORT_FUTURE_DATE_TOLERANCE_DAYS'
      | 'IMPORT_MAX_ROWS'
      | 'IMPORT_PROCESSING_TIMEOUT'
      | 'IMPORT_DUPLICATE_HIGH_SCORE'
      | 'IMPORT_DUPLICATE_LOW_SCORE'
      | 'DOCUMENT_IMPORT_SOURCE_MAX_BYTES'
      | 'IMPORT_PDF_EXTRACTION_TIMEOUT'
      | 'IMPORT_PDF_MAX_PAGES'
      | 'IMPORT_PDF_MAX_TEXT_ITEMS'
      | 'IMPORT_PDF_MAX_TEXT_CHARS'
      | 'IMPORT_PDF_WORKER_MAX_OLD_MB'
      | 'IMPORT_PDF_MIN_PAGE_TEXT_CHARS'
    >
  > &
    Partial<Pick<WorkerConfig, 'IMPORT_STAGING_RETENTION'>>,
): Partial<ImportsRuntime['settings']> {
  // `IMPORT_MAX_ROWS` manda; `IMPORT_CSV_MAX_ROWS` queda como alias de compatibilidad (add-import-pipeline decisión 17).
  const maxRows = config.IMPORT_MAX_ROWS ?? config.IMPORT_CSV_MAX_ROWS;
  return {
    ...(config.IMPORT_PROCESSING_TIMEOUT ? { processingTimeoutMs: config.IMPORT_PROCESSING_TIMEOUT } : {}),
    ...(config.IMPORT_PDF_EXTRACTION_TIMEOUT
      ? { pdfExtractionTimeoutMs: config.IMPORT_PDF_EXTRACTION_TIMEOUT }
      : {}),
    ...(config.IMPORT_PDF_MAX_PAGES ? { pdfMaxPages: config.IMPORT_PDF_MAX_PAGES } : {}),
    ...(config.IMPORT_PDF_MAX_TEXT_ITEMS ? { pdfMaxTextItems: config.IMPORT_PDF_MAX_TEXT_ITEMS } : {}),
    ...(config.IMPORT_PDF_MAX_TEXT_CHARS ? { pdfMaxTextChars: config.IMPORT_PDF_MAX_TEXT_CHARS } : {}),
    ...(config.IMPORT_PDF_WORKER_MAX_OLD_MB
      ? { pdfWorkerMaxOldMb: config.IMPORT_PDF_WORKER_MAX_OLD_MB }
      : {}),
    ...(config.IMPORT_PDF_MIN_PAGE_TEXT_CHARS
      ? { pdfMinPageTextChars: config.IMPORT_PDF_MIN_PAGE_TEXT_CHARS }
      : {}),
    ...(config.IMPORT_DUPLICATE_HIGH_SCORE !== undefined
      ? { duplicateHighScore: config.IMPORT_DUPLICATE_HIGH_SCORE.toFixed(4) }
      : {}),
    ...(config.IMPORT_DUPLICATE_LOW_SCORE !== undefined
      ? { duplicateLowScore: config.IMPORT_DUPLICATE_LOW_SCORE.toFixed(4) }
      : {}),
    ...(config.DOCUMENT_IMPORT_SOURCE_MAX_BYTES
      ? { documentMaxBytes: config.DOCUMENT_IMPORT_SOURCE_MAX_BYTES }
      : {}),
    ...(config.IMPORT_CSV_MAX_BYTES ? { maxBytes: config.IMPORT_CSV_MAX_BYTES } : {}),
    ...(maxRows ? { maxRows } : {}),
    ...(config.IMPORT_CSV_MAX_COLUMNS ? { maxColumns: config.IMPORT_CSV_MAX_COLUMNS } : {}),
    ...(config.IMPORT_PERSIST_BATCH_SIZE ? { batchSize: config.IMPORT_PERSIST_BATCH_SIZE } : {}),
    ...(config.IMPORT_REVIEW_TTL ? { reviewTtlMs: config.IMPORT_REVIEW_TTL } : {}),
    ...(config.IMPORT_STAGING_RETENTION ? { stagingRetentionMs: config.IMPORT_STAGING_RETENTION } : {}),
    ...(config.IMPORT_FUTURE_DATE_TOLERANCE_DAYS !== undefined
      ? { futureToleranceDays: config.IMPORT_FUTURE_DATE_TOLERANCE_DAYS }
      : {}),
  };
}

/**
 * Adapter del puerto de periodos de COMMITMENTS sobre `PeriodQuery` de PLANNING (vive en la composición para que
 * COMMITMENTS no dependa de `@pf/planning`, decisión 1 de add-recurrence-engine).
 */
export function financialPeriodPort(periods: PeriodQuery): FinancialPeriodPort {
  const view = (p: Awaited<ReturnType<PeriodQuery['getPeriod']>>) =>
    p
      ? { id: p.id, label: p.label, periodStart: p.periodStart, periodEnd: p.periodEnd, status: p.status }
      : null;
  return {
    getPeriod: async (input) => view(await periods.getPeriod(input)),
    getPeriodContaining: async (input) => view(await periods.getPeriodContaining(input)),
  };
}

/**
 * Adapter de los nombres de provider de COMMITMENTS sobre el catálogo de contrapartes de CLASSIFICATION (vive en la
 * composición: los contextos solo se hablan por contratos; openspec add-subscriptions).
 */
export function counterpartyNamesOf(catalog: CounterpartyCatalogQuery): CounterpartyNames {
  return {
    namesOf: async ({ workspaceId, counterpartyIds }) =>
      new Map(
        (await catalog.counterpartiesByIds({ workspaceId, counterpartyIds })).map(
          (c) => [c.counterpartyId, c.name] as const,
        ),
      ),
  };
}

/** Opciones de datos de demostración de IDENTITY desde la configuración y la cola (add-demo-data). */
export function demoDataOptions(
  config: Pick<ApiConfig, 'PFOS_ENV'> & { readonly DEMO_DATA_ENABLED?: boolean | undefined },
  queue: JobQueue,
): DemoDataOptions {
  return {
    settings: {
      enabled: demoDataEnabled(config),
      datasetVersion: DEMO_MANIFEST.datasetVersion,
      workspaceName: DEMO_MANIFEST.workspaceName,
      modules: DEMO_MANIFEST.modules,
    },
    jobs: demoJobsPort(queue),
  };
}
