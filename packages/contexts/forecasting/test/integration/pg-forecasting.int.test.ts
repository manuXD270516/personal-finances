import { randomUUID } from 'node:crypto';
import { PgUnitOfWork, requireSqlExecutor, runWithRequestContext } from '@pf/platform/api';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import type { StoredEvaluation, StoredKnownItem, StoredSeries } from '../../src/application/ports.js';
import { ForecastRun, SpendingAnomaly, type AnomalyReason } from '../../src/domain/index.js';
import {
  PgAnomalyMaintenance,
  PgAnomalyRepository,
  PgAnomalyScanRepository,
} from '../../src/infrastructure/pg-anomalies.js';
import {
  PgEvaluationRepository,
  PgForecastOperations,
  PgForecastingUnitOfWork,
  PgMaintenance,
  PgRunRepository,
  PgSeriesRepository,
} from '../../src/infrastructure/pg-forecasting.js';

declare module 'vitest' {
  export interface ProvidedContext {
    deps: { readonly databaseUrl: string; readonly migratorUrl: string; readonly workerDatabaseUrl: string };
  }
}

const deps = inject('deps');

// `forecasting.*` contra PostgreSQL 18 real (openspec add-ml-forecasting-service, tarea 5.2): índice único «una corrida
// activa por workspace» (carrera de dos solicitudes), reclamo `FOR UPDATE SKIP LOCKED`, control optimista, series y puntos
// con sus CHECK, aislamiento entre workspaces (RLS forzada fail-closed, PF002) y barrido de mantenimiento sin contexto.
let app: Pool;
let worker: Pool;
let migrator: Pool;
let user: string;
const w1 = randomUUID();
const w2 = randomUUID();
// El ejecutor, el reintento y la purga corren como `pf_worker` (miembro de `pf_app`); la API (`pf_app`) solo lee e inserta.
let uow: PgForecastingUnitOfWork;
let appUow: PgForecastingUnitOfWork;
const runs = new PgRunRepository();
const series = new PgSeriesRepository();
const operations = new PgForecastOperations();
const AT = '2026-11-01T09:15:00.000Z';

const asUser = <T>(fn: () => Promise<T>): Promise<T> =>
  runWithRequestContext({ actor: { type: 'USER', userId: user }, origin: 'api' }, fn);
const inWs = <T>(ws: string, fn: () => Promise<T>): Promise<T> => asUser(() => uow.run(ws, fn));

async function sqlState(fn: () => Promise<unknown>): Promise<string | undefined> {
  try {
    await fn();
  } catch (err) {
    return (err as { code?: string }).code;
  }
  return undefined;
}

const newRun = (ws: string, trigger: 'MANUAL' | 'SCHEDULED' = 'SCHEDULED', at = AT) =>
  ForecastRun.request({
    id: randomUUID(),
    workspaceId: ws,
    trigger,
    requestedBy: trigger === 'MANUAL' ? user : null,
    at,
    reportingCurrency: 'BOB',
  });

const point = (months: number, period: string) => ({
  period,
  monthsAhead: months,
  prediction: '4350.00',
  lower80: '3980.00',
  upper80: '4790.00',
  lower95: '3810.00',
  upper95: '5050.00',
  baselineValue: '4210.00',
  knownFuture: '700.00',
  predictedVariable: '3650.00',
  variableLower80: '3280.00',
  variableUpper80: '4090.00',
  knownBlankCount: 1,
  drivers: [
    { type: 'HISTORICAL_AVERAGE' as const, value: '3600.00', effect: null, periods: [], refCount: 0 },
    { type: 'TREND_AND_LEVEL' as const, value: null, effect: '50.00', periods: [], refCount: 0 },
    { type: 'KNOWN_RECURRING' as const, value: '700.00', effect: null, periods: [], refCount: 2 },
  ],
});

const storedSeries = (runId: string, ws: string, over: Partial<StoredSeries> = {}): StoredSeries => ({
  id: randomUUID(),
  runId,
  workspaceId: ws,
  opaqueRef: 's1',
  scope: 'TOTAL_EXPENSE',
  scopeRef: null,
  name: 'TOTAL_EXPENSE',
  currency: 'BOB',
  scale: 2,
  readiness: 'MODEL',
  readinessReasons: [],
  historyFrom: '2025-11',
  historyTo: '2026-10',
  historyPeriods: 12,
  groupedCategoryIds: [],
  modelName: 'mean_last_n',
  modelVersion: '1',
  baselineMethod: 'MEAN_LAST_N',
  baselineN: 6,
  status: 'PUBLISHED',
  points: [point(1, '2026-11'), point(2, '2026-12')],
  selectedBy: 'BACKTEST',
  mase: '0.7800',
  baselineMase: '0.9000',
  coverage80: '0.8000',
  confidence: 'MEDIUM',
  ...over,
});

beforeAll(async () => {
  app = new Pool({ connectionString: deps.databaseUrl, max: 6 });
  migrator = new Pool({ connectionString: deps.migratorUrl, max: 2 });
  worker = new Pool({ connectionString: deps.workerDatabaseUrl, max: 6 });
  uow = new PgForecastingUnitOfWork(worker);
  appUow = new PgForecastingUnitOfWork(app);
  const { rows } = await migrator.query<{ id: string }>(
    `SELECT iam.provision_user('https://idp.test/forecasting', $1, $2, 'U1') AS id`,
    [`sub-forecasting-${randomUUID()}`, `forecasting-${randomUUID()}@demo.pfos.test`],
  );
  user = rows[0]!.id;
  const setup = new PgUnitOfWork(app);
  for (const ws of [w1, w2]) {
    await setup.run({ userId: user, workspaceId: ws }, async () => {
      await requireSqlExecutor().query(
        `INSERT INTO iam.workspace (id, name, base_currency, time_zone, locale) VALUES ($1, 'Forecasting', 'BOB', 'America/La_Paz', 'es-BO')`,
        [ws],
      );
      await requireSqlExecutor().query(
        `INSERT INTO iam.workspace_membership (workspace_id, user_id, role) VALUES ($1, $2, 'OWNER')`,
        [ws, user],
      );
    });
  }
}, 120_000);

afterAll(async () => {
  await app?.end();
  await worker?.end();
  await migrator?.end();
});

describe('PgRunRepository', () => {
  it('[TC-FORECAST-SERVICE-006] la carrera de dos solicitudes simultáneas deja una sola corrida activa', async () => {
    const a = newRun(w1, 'MANUAL');
    const b = newRun(w1, 'MANUAL');
    const results = await Promise.all([
      inWs(w1, () => runs.insertIfNoActive(a)),
      inWs(w1, () => runs.insertIfNoActive(b)),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await inWs(w1, () => runs.hasActive(w1))).toBe(true);
    // Terminada la activa (fallida), otra corrida puede crearse.
    const winner = results[0] ? a : b;
    await inWs(w1, async () => {
      const run = (await runs.findById(w1, winner.id))!;
      const v = run.version;
      run.start(AT);
      run.failAttempt('SERVICE_UNAVAILABLE', AT, {
        maxAttempts: 1,
        baseDelayMs: 1,
        factor: 1,
        windowMs: 86_400_000,
        stallMs: 900_000,
      });
      expect(await runs.save(run, v)).toBe(true);
    });
    expect(await inWs(w1, () => runs.insertIfNoActive(newRun(w1)))).toBe(true);
  });

  it('round-trip, reclamo FOR UPDATE SKIP LOCKED por antigüedad y control optimista por versión', async () => {
    const first = newRun(w2, 'SCHEDULED', '2026-11-02T09:00:00.000Z');
    expect(await inWs(w2, () => runs.insertIfNoActive(first))).toBe(true);
    const claimed = await inWs(w2, () => runs.claimNext(w2, '2026-11-02T09:00:00.000Z'));
    expect(claimed?.id).toBe(first.id);
    expect(claimed?.snapshot.trigger).toBe('SCHEDULED');
    expect(await inWs(w2, () => runs.claimNext(w2, '2026-11-01T00:00:00.000Z'))).toBeNull(); // espera sin cumplir
    const stale = (await inWs(w2, () => runs.findById(w2, first.id)))!;
    const fresh = (await inWs(w2, () => runs.findById(w2, first.id)))!;
    const v = fresh.version;
    fresh.start('2026-11-02T09:01:00.000Z');
    expect(await inWs(w2, () => runs.save(fresh, v))).toBe(true);
    stale.start('2026-11-02T09:01:30.000Z');
    expect(await inWs(w2, () => runs.save(stale, v))).toBe(false);
    const loaded = (await inWs(w2, () => runs.findById(w2, first.id)))!;
    expect(loaded.status).toBe('RUNNING');
    expect(loaded.snapshot.startedAt).toBe('2026-11-02T09:01:00.000Z');
    expect(await inWs(w2, () => runs.claimStalled(w2, '2026-11-02T09:30:00.000Z'))).toHaveLength(1);
  });

  it('[TC-FORECAST-SERVICE-033] una corrida de otro workspace no se revela y sin contexto la RLS falla (PF002)', async () => {
    const run = newRun(w1, 'SCHEDULED', '2026-12-01T09:15:00.000Z');
    // w1 puede tener una activa: termina la anterior antes.
    const mine = await inWs(w1, () => runs.latestAttempt(w1));
    expect(mine).not.toBeNull();
    expect(await inWs(w2, () => runs.findById(w2, mine!.id))).toBeNull();
    expect(await inWs(w2, () => runs.findById(w1, mine!.id))).toBeNull();
    void run;
    expect(await sqlState(() => app.query('SELECT count(*) FROM forecasting.forecast_run'))).toBe('PF002');
  });

  it('[TC-FORECAST-SERVICE-025] series y puntos: round-trip a la escala de la moneda y CHECK de intervalos', async () => {
    const w = randomUUID();
    const setup = new PgUnitOfWork(app);
    await setup.run({ userId: user, workspaceId: w }, async () => {
      await requireSqlExecutor().query(
        `INSERT INTO iam.workspace (id, name, base_currency, time_zone, locale) VALUES ($1, 'Series', 'BOB', 'America/La_Paz', 'es-BO')`,
        [w],
      );
      await requireSqlExecutor().query(
        `INSERT INTO iam.workspace_membership (workspace_id, user_id, role) VALUES ($1, $2, 'OWNER')`,
        [w, user],
      );
    });
    const run = newRun(w);
    await inWs(w, () => runs.insertIfNoActive(run));
    const s = storedSeries(run.id, w);
    const cat = storedSeries(run.id, w, {
      opaqueRef: 's2',
      scope: 'CATEGORY',
      scopeRef: randomUUID(),
      name: 'Restaurantes',
      groupedCategoryIds: [randomUUID()],
      readiness: 'SIMPLE',
      readinessReasons: [{ code: 'TOO_FEW_PERIODS', missingForSimple: 0, missingForModel: 2 }],
    });
    const insufficient = storedSeries(run.id, w, {
      opaqueRef: 'x3',
      scope: 'CATEGORY',
      scopeRef: randomUUID(),
      name: 'Gimnasio',
      readiness: 'INSUFFICIENT',
      status: 'INSUFFICIENT',
      modelName: null,
      modelVersion: null,
      baselineMethod: null,
      baselineN: null,
      points: [],
    });
    await inWs(w, () => series.insertAll([s, cat, insufficient]));
    const loaded = await inWs(w, () => series.listByRun(w, run.id));
    expect(loaded.map((x) => x.scope)).toEqual(['TOTAL_EXPENSE', 'CATEGORY', 'CATEGORY']);
    const total = loaded.find((x) => x.scope === 'TOTAL_EXPENSE')!;
    expect(total.points[0]).toEqual(point(1, '2026-11'));
    expect(loaded.find((x) => x.name === 'Restaurantes')?.readinessReasons[0]?.missingForModel).toBe(2);
    expect(loaded.find((x) => x.name === 'Restaurantes')?.groupedCategoryIds).toHaveLength(1);
    // Un intervalo desordenado viola el CHECK de la tabla.
    const bad = storedSeries(run.id, w, {
      opaqueRef: 's9',
      scope: 'TOTAL_INCOME',
      name: 'TOTAL_INCOME',
      points: [{ ...point(1, '2026-11'), lower80: '4500.00' }],
    });
    expect(await sqlState(() => inWs(w, () => series.insertAll([bad])))).toBe('23514');
    // Una serie repetida por (corrida, alcance, referencia) viola la clave única (NULLS NOT DISTINCT).
    expect(
      await sqlState(() => inWs(w, () => series.insertAll([storedSeries(run.id, w, { opaqueRef: 's77' })]))),
    ).toBe('23505');
  });
});

describe('componentes del pronóstico (add-expense-forecasts)', () => {
  const setupWorkspace = async (name: string): Promise<string> => {
    const w = randomUUID();
    const setup = new PgUnitOfWork(app);
    await setup.run({ userId: user, workspaceId: w }, async () => {
      await requireSqlExecutor().query(
        `INSERT INTO iam.workspace (id, name, base_currency, time_zone, locale) VALUES ($1, $2, 'BOB', 'America/La_Paz', 'es-BO')`,
        [w, name],
      );
      await requireSqlExecutor().query(
        `INSERT INTO iam.workspace_membership (workspace_id, user_id, role) VALUES ($1, $2, 'OWNER')`,
        [w, user],
      );
    });
    return w;
  };
  const known = (over: Partial<StoredKnownItem> = {}): StoredKnownItem => ({
    period: '2026-12' as StoredKnownItem['period'],
    date: '2026-12-01',
    label: 'Alquiler',
    kind: 'EXPENSE',
    amountType: 'FIXED',
    amount: '2500.00',
    originalAmount: null,
    managedBy: 'USER',
    source: { context: 'COMMITMENTS', id: randomUUID() },
    categoryId: randomUUID(),
    withoutAmount: false,
    currency: 'BOB',
    ...over,
  });

  it('[TC-FORECAST-CASHFLOW-003] una serie del gasto variable líquido por moneda (BOB y USD) se guarda y se lee en su moneda', async () => {
    const w = await setupWorkspace('Gasto líquido');
    const run = newRun(w);
    await inWs(w, () => runs.insertIfNoActive(run));
    const liquid = (currency: string, ref: string, prediction: string) =>
      storedSeries(run.id, w, {
        opaqueRef: ref,
        scope: 'LIQUID_VARIABLE_OUTFLOW',
        scopeRef: null,
        name: currency,
        currency,
        points: [
          {
            ...point(1, '2026-11'),
            prediction,
            lower80: prediction,
            upper80: prediction,
            lower95: prediction,
            upper95: prediction,
            knownFuture: '0.00',
            predictedVariable: prediction,
            variableLower80: prediction,
            variableUpper80: prediction,
          },
        ],
      });
    await inWs(w, () =>
      series.insertAll([
        storedSeries(run.id, w),
        liquid('BOB', 's2', '1152.00'),
        liquid('USD', 's3', '120.00'),
      ]),
    );
    const loaded = await inWs(w, () => series.listByRun(w, run.id));
    const byCurrency = loaded.filter((x) => x.scope === 'LIQUID_VARIABLE_OUTFLOW');
    expect(byCurrency.map((x) => [x.currency, x.points[0]?.prediction])).toEqual([
      ['BOB', '1152.00'],
      ['USD', '120.00'],
    ]);
    // Dos series del mismo scope y de la misma moneda siguen siendo inválidas.
    expect(
      await sqlState(() =>
        inWs(w, () => series.insertAll([{ ...liquid('BOB', 's4', '10.00'), id: randomUUID() }])),
      ),
    ).toBe('23505');
  });

  it('[TC-FORECAST-EXPENSE-001] conocidos, motivos, backtesting y metadatos hacen el round-trip a la escala de la moneda', async () => {
    const w = await setupWorkspace('Componentes');
    const run = newRun(w);
    await inWs(w, () => runs.insertIfNoActive(run));
    const spotify = known({
      label: 'Spotify',
      date: '2026-12-20',
      amountType: 'ESTIMATED',
      amount: '69.53',
      originalAmount: { amount: '9.99', currency: 'USD' },
      managedBy: 'SUBSCRIPTION',
    });
    const luz = known({
      label: 'Luz',
      date: '2026-12-12',
      amountType: 'VARIABLE',
      amount: null,
      withoutAmount: true,
    });
    const s = storedSeries(run.id, w, {
      backtest: [
        {
          modelName: 'ETS_DAMPED',
          origins: 6,
          mase: '0.7800',
          coverage80: '0.8000',
          bias: '0.1000',
          selected: true,
        },
        {
          modelName: 'MEAN_LAST_6',
          origins: 6,
          mase: '0.9000',
          coverage80: '0.5000',
          bias: '-0.2000',
          selected: false,
        },
      ],
      knownItems: [known(), spotify, luz],
    });
    await inWs(w, () => series.insertAll([s]));
    await inWs(w, () =>
      series.saveRunMetadata(w, run.id, {
        seed: 1_234_567_890,
        modelSet: 'phase8-v1',
        conversion: { rateDate: '2026-11-05', ratesUsed: [{ rate: 'USD' }] },
      }),
    );
    const [loaded] = await inWs(w, () => series.listByRun(w, run.id));
    expect(loaded?.selectedBy).toBe('BACKTEST');
    expect(loaded?.mase).toBe('0.7800');
    expect(loaded?.baselineMase).toBe('0.9000');
    expect(loaded?.coverage80).toBe('0.8000');
    expect(loaded?.confidence).toBe('MEDIUM');
    expect(loaded?.points[0]?.knownFuture).toBe('700.00');
    expect(loaded?.points[0]?.drivers?.map((d) => d.type)).toEqual([
      'HISTORICAL_AVERAGE',
      'TREND_AND_LEVEL',
      'KNOWN_RECURRING',
    ]);
    const items = await inWs(w, () =>
      series.listKnownItems(w, run.id, { scope: 'TOTAL_EXPENSE', scopeRef: null }, '2026-12'),
    );
    expect(items.map((i) => i.label)).toEqual(['Alquiler', 'Luz', 'Spotify']); // por fecha
    expect(items.find((i) => i.label === 'Spotify')).toMatchObject({
      amount: '69.53',
      originalAmount: { amount: '9.99', currency: 'USD' },
      amountType: 'ESTIMATED',
    });
    expect(items.find((i) => i.label === 'Luz')).toMatchObject({ amount: null, withoutAmount: true });
    expect(
      await inWs(w, () =>
        series.listKnownItems(w, run.id, { scope: 'TOTAL_EXPENSE', scopeRef: null }, '2027-01'),
      ),
    ).toEqual([]);
    expect(await inWs(w, () => series.runMetadata(w, run.id))).toEqual({
      seed: 1_234_567_890,
      modelSet: 'phase8-v1',
      conversion: { rateDate: '2026-11-05', ratesUsed: [{ rate: 'USD' }] },
    });
    const { rows } = await asUser(() =>
      uow.run(w, async () =>
        requireSqlExecutor().query(
          `SELECT model_name, mase::text AS mase, selected FROM forecasting.backtest_result ORDER BY model_name`,
        ),
      ),
    );
    expect(rows).toEqual([
      { model_name: 'ETS_DAMPED', mase: '0.7800', selected: true },
      { model_name: 'MEAN_LAST_6', mase: '0.9000', selected: false },
    ]);
  });

  it('[TC-SECURITY-RLS-007] los conocidos y el backtesting de otro workspace no se revelan y sin contexto falla (PF002)', async () => {
    const wa = await setupWorkspace('Aislamiento A');
    const wb = await setupWorkspace('Aislamiento B');
    const run = newRun(wa);
    await inWs(wa, () => runs.insertIfNoActive(run));
    await inWs(wa, () =>
      series.insertAll([
        storedSeries(run.id, wa, {
          knownItems: [known()],
          backtest: [
            { modelName: 'NAIVE', origins: 2, mase: '1.0000', coverage80: null, bias: null, selected: true },
          ],
        }),
      ]),
    );
    expect(
      await inWs(wb, () =>
        series.listKnownItems(wb, run.id, { scope: 'TOTAL_EXPENSE', scopeRef: null }, '2026-12'),
      ),
    ).toEqual([]);
    for (const table of ['forecast_known_item', 'backtest_result']) {
      expect(await sqlState(() => app.query(`SELECT count(*) FROM forecasting.${table}`))).toBe('PF002');
    }
    const other = await inWs(wb, async () =>
      requireSqlExecutor().query(`SELECT count(*)::int AS n FROM forecasting.forecast_known_item`),
    );
    expect(other.rows[0]).toEqual({ n: 0 });
  });

  it('[TC-FORECAST-EXPENSE-001] un conocido con categoría nula o un CHECK de tipo inválido: el tipo desconocido se rechaza', async () => {
    const w = await setupWorkspace('Check');
    const run = newRun(w);
    await inWs(w, () => runs.insertIfNoActive(run));
    const bad = storedSeries(run.id, w, {
      knownItems: [known({ kind: 'TRANSFER' as StoredKnownItem['kind'] })],
    });
    expect(await sqlState(() => inWs(w, () => series.insertAll([bad])))).toBe('23514');
  });
});

describe('permisos de pf_app', () => {
  it('[TC-FORECAST-SERVICE-033] la API (pf_app) crea y lee corridas pero no las actualiza ni las borra; los puntos son solo inserción', async () => {
    const run = newRun(w2, 'MANUAL', '2027-01-01T09:00:00.000Z');
    const second = await asUser(() => appUow.run(w2, () => runs.insertIfNoActive(run)));
    expect(typeof second).toBe('boolean');
    const mine = await asUser(() => appUow.run(w2, () => runs.latestAttempt(w2)));
    expect(mine).not.toBeNull();
    const forged = ForecastRun.restore({ ...mine!.snapshot, version: mine!.version + 1 });
    expect(await sqlState(() => asUser(() => appUow.run(w2, () => runs.save(forged, mine!.version))))).toBe(
      '42501',
    );
    expect(await sqlState(() => asUser(() => appUow.run(w2, () => runs.save(forged, mine!.version))))).toBe(
      '42501',
    );
    expect(
      await sqlState(() =>
        asUser(() => appUow.run(w2, () => new PgMaintenance(appUow).deleteRuns(w2, [mine!.id]))),
      ),
    ).toBe('42501');
  });
});

describe('PgForecastOperations', () => {
  it('la corrida manual crea la operación FORECAST con el mismo id y la actualiza', async () => {
    const w = randomUUID();
    const setup = new PgUnitOfWork(app);
    await setup.run({ userId: user, workspaceId: w }, async () => {
      await requireSqlExecutor().query(
        `INSERT INTO iam.workspace (id, name, base_currency, time_zone, locale) VALUES ($1, 'Ops', 'BOB', 'America/La_Paz', 'es-BO')`,
        [w],
      );
      await requireSqlExecutor().query(
        `INSERT INTO iam.workspace_membership (workspace_id, user_id, role) VALUES ($1, $2, 'OWNER')`,
        [w, user],
      );
    });
    const id = randomUUID();
    await inWs(w, async () => {
      await operations.create({ id, workspaceId: w, requestedBy: user });
      await operations.update(w, id, { status: 'FAILED', progressPct: 100, error: { code: 'TIMEOUT' } });
      const { rows } = (await requireSqlExecutor().query(
        `SELECT kind, status, error FROM platform.operation WHERE workspace_id = $1 AND id = $2`,
        [w, id],
      )) as { rows: { kind: string; status: string; error: { code: string } }[] };
      expect(rows[0]).toMatchObject({ kind: 'FORECAST', status: 'FAILED', error: { code: 'TIMEOUT' } });
    });
  });
});

describe('PgMaintenance', () => {
  it('el barrido sin contexto (pf_maintenance) ve las corridas debidas y los candidatos a purga; borrar exige el contexto', async () => {
    const maintenance = new PgMaintenance(uow);
    const due = await maintenance.dueRuns('2099-01-01T00:00:00.000Z', '2099-01-01T00:00:00.000Z', 50);
    expect(due.length).toBeGreaterThan(0);
    const w = randomUUID();
    const setup = new PgUnitOfWork(app);
    await setup.run({ userId: user, workspaceId: w }, async () => {
      await requireSqlExecutor().query(
        `INSERT INTO iam.workspace (id, name, base_currency, time_zone, locale) VALUES ($1, 'Purga', 'BOB', 'America/La_Paz', 'es-BO')`,
        [w],
      );
      await requireSqlExecutor().query(
        `INSERT INTO iam.workspace_membership (workspace_id, user_id, role) VALUES ($1, $2, 'OWNER')`,
        [w, user],
      );
    });
    const old = newRun(w, 'SCHEDULED', '2026-01-01T05:15:00.000Z');
    await inWs(w, () => runs.insertIfNoActive(old));
    await inWs(w, async () => {
      const r = (await runs.findById(w, old.id))!;
      const v = r.version;
      r.start('2026-01-01T05:16:00.000Z');
      r.noData({ at: '2026-01-01T05:17:00.000Z', asOfPeriod: null, seriesInsufficient: 3 });
      await runs.save(r, v);
      await series.insertAll([
        storedSeries(r.id, w, { status: 'INSUFFICIENT', readiness: 'INSUFFICIENT', points: [] }),
      ]);
    });
    const candidates = await maintenance.purgeCandidates({
      supersededBeforeIso: '2026-11-01T00:00:00.000Z',
      failedBeforeIso: '2026-11-01T00:00:00.000Z',
    });
    expect(candidates.some((c) => c.runId === old.id && c.status === 'INSUFFICIENT_DATA')).toBe(true);
    expect(await inWs(w, () => maintenance.deleteRuns(w, [old.id]))).toBe(1);
    // La cascada se llevó las series y los puntos.
    expect(await inWs(w, () => series.listByRun(w, old.id))).toHaveLength(0);
  });
});

// ───────────────────────────────────────────────────────────── gastos atípicos (add-spending-anomaly-detection)

const REASON: AnomalyReason = {
  kind: 'CATEGORY_OUTLIER',
  categoryId: randomUUID(),
  counterpartyId: null,
  reference: '80.00',
  ratio: '3.8',
  robustScore: '20.15',
  sampleSize: 12,
};
const newAnomaly = (ws: string, date: string, tx: string = randomUUID(), version = 1) =>
  SpendingAnomaly.detect({
    id: randomUUID(),
    workspaceId: ws,
    transactionId: tx,
    transactionVersion: version,
    transactionDate: date,
    amount: { amount: '50.00', currency: 'USD' },
    reportingAmount: { amount: '348.00', currency: 'BOB' },
    categoryIds: [REASON.categoryId as string],
    counterpartyId: null,
    reasons: [REASON],
    at: AT,
  });

describe('PgAnomalyRepository', () => {
  const anomalies = new PgAnomalyRepository();
  const scans = new PgAnomalyScanRepository();

  it('[TC-FORECAST-ANOMALY-023] inserta una vez por transacción y versión, round-trip y control optimista', async () => {
    const a = newAnomaly(w1, '2026-11-12');
    expect(await inWs(w1, () => anomalies.insert(a))).toBe(true);
    // La misma transacción y versión no se inserta dos veces (idempotencia de la pasada).
    const dup = newAnomaly(w1, '2026-11-12', a.snapshot.transactionId, 1);
    expect(await inWs(w1, () => anomalies.insert(dup))).toBe(false);
    const read = await inWs(w1, () => anomalies.findById(w1, a.id));
    expect(read?.snapshot).toMatchObject({
      status: 'OPEN',
      amount: { amount: '50.00', currency: 'USD' },
      reportingAmount: { amount: '348.00', currency: 'BOB' },
      transactionDate: '2026-11-12',
      version: 1,
    });
    expect(read?.snapshot.reasons).toEqual([REASON]);
    const v = read!.version;
    read!.dismiss({ actorId: user, at: AT, reason: 'EXPECTED_ONE_OFF' });
    expect(await inWs(w1, () => anomalies.save(read!, v))).toBe(true);
    // Una versión vieja pierde la carrera.
    expect(await inWs(w1, () => anomalies.save(read!, v))).toBe(false);
    const dismissed = await inWs(w1, () => anomalies.list(w1, { status: 'DISMISSED', limit: 10 }));
    expect(dismissed.map((x) => x.id)).toContain(a.id);
  });

  it('[TC-FORECAST-ANOMALY-020] una versión nueva reemplaza las anteriores y la lista las oculta', async () => {
    const tx = randomUUID();
    const v1 = newAnomaly(w1, '2026-11-12', tx, 1);
    await inWs(w1, () => anomalies.insert(v1));
    await inWs(w1, () => anomalies.insert(newAnomaly(w1, '2026-11-12', tx, 2)));
    expect(await inWs(w1, () => anomalies.supersedeOlder(w1, tx, 2))).toBe(1);
    const found = await inWs(w1, () => anomalies.byTransactionIds(w1, [tx]));
    expect(found.map((x) => x.snapshot.transactionVersion)).toEqual([2]);
    // Reemplazado: ya no se puede descartar (404 en la aplicación).
    expect(await inWs(w1, () => anomalies.findById(w1, v1.id))).toBeNull();
  });

  it('[TC-FORECAST-ANOMALY-023] un gasto atípico de otro workspace no se ve ni se modifica (RLS forzada)', async () => {
    const a = newAnomaly(w2, '2026-11-12');
    await inWs(w2, () => anomalies.insert(a));
    expect(await inWs(w1, () => anomalies.findById(w1, a.id))).toBeNull();
    expect(await inWs(w1, () => anomalies.byTransactionIds(w1, [a.snapshot.transactionId]))).toEqual([]);
    const other = SpendingAnomaly.restore({ ...a.snapshot, workspaceId: w1 });
    expect(await inWs(w1, () => anomalies.save(other, 1))).toBe(false);
    // Sin contexto de workspace la tabla falla cerrada (PF002).
    const code = await sqlState(() =>
      new PgForecastingUnitOfWork(app).runSystem(() => anomalies.countByStatus(w1, 'OPEN')),
    );
    expect(code).toBe('PF002');
  });

  it('[TC-FORECAST-ANOMALY-012] las evaluaciones registradas se leen desde la fecha pedida y repetirlas es inocuo', async () => {
    const tx = randomUUID();
    await inWs(w1, () => scans.record(w1, [{ transactionId: tx, version: 1 }], AT));
    await inWs(w1, () => scans.record(w1, [{ transactionId: tx, version: 1 }], AT));
    expect((await inWs(w1, () => scans.evaluated(w1, '2026-10-01T00:00:00.000Z'))).has(`${tx}:1`)).toBe(true);
    expect((await inWs(w1, () => scans.evaluated(w1, '2026-12-01T00:00:00.000Z'))).has(`${tx}:1`)).toBe(
      false,
    );
    expect((await inWs(w2, () => scans.evaluated(w2, '2026-10-01T00:00:00.000Z'))).has(`${tx}:1`)).toBe(
      false,
    );
  });

  it('[TC-FORECAST-ANOMALY-024] la retención purga por el rol de mantenimiento los gastos atípicos de hace más de 25 meses y las evaluaciones viejas', async () => {
    const w = randomUUID();
    await new PgUnitOfWork(app).run({ userId: user, workspaceId: w }, async () => {
      await requireSqlExecutor().query(
        `INSERT INTO iam.workspace (id, name, base_currency, time_zone, locale) VALUES ($1, 'Retención', 'BOB', 'America/La_Paz', 'es-BO')`,
        [w],
      );
      await requireSqlExecutor().query(
        `INSERT INTO iam.workspace_membership (workspace_id, user_id, role) VALUES ($1, $2, 'OWNER')`,
        [w, user],
      );
    });
    const oldOne = newAnomaly(w, '2024-01-10');
    const recent = newAnomaly(w, '2026-11-12');
    await inWs(w, () => anomalies.insert(oldOne));
    await inWs(w, () => anomalies.insert(recent));
    await inWs(w, () =>
      scans.record(
        w,
        [{ transactionId: oldOne.snapshot.transactionId, version: 1 }],
        '2026-01-01T00:00:00.000Z',
      ),
    );
    const maintenance = new PgAnomalyMaintenance(uow);
    const input = { transactionBefore: '2024-10-25', scanBeforeIso: '2026-10-14T00:00:00.000Z' };
    expect(await maintenance.purgeCandidates(input)).toContain(w);
    expect(await inWs(w, () => maintenance.purge(w, input))).toEqual({ anomalies: 1, scans: 1 });
    expect(await inWs(w, () => anomalies.findById(w, oldOne.id))).toBeNull();
    expect(await inWs(w, () => anomalies.findById(w, recent.id))).not.toBeNull();
  });
});

describe('PgEvaluationRepository (add-forecast-accuracy)', () => {
  const evaluations = new PgEvaluationRepository();
  const evaluation = (ws: string, over: Partial<StoredEvaluation> = {}): StoredEvaluation => ({
    workspaceId: ws,
    period: '2026-11',
    scope: 'TOTAL_EXPENSE',
    scopeRef: null,
    currency: 'BOB',
    monthsAhead: 1,
    forecastRunId: randomUUID(),
    modelName: 'ets',
    modelVersion: '1.2',
    prediction: '4350.00',
    lower80: '3980.00',
    upper80: '4790.00',
    lower95: '3810.00',
    upper95: '5050.00',
    actual: '4512.40',
    naiveValue: '4100.00',
    evaluatedAt: '2026-12-06T09:15:00.000Z',
    firstEvaluatedAt: '2026-12-06T09:15:00.000Z',
    ...over,
  });

  it('[TC-FORECAST-ACCURACY-005] el round-trip conserva los decimales y la reevaluación actualiza el real sin tocar la primera evaluación', async () => {
    const first = evaluation(w1);
    await inWs(w1, () => evaluations.upsertAll([first]));
    const [stored] = await inWs(w1, () => evaluations.listByPeriods(w1, ['2026-11']));
    expect(stored).toMatchObject({
      scope: 'TOTAL_EXPENSE',
      scopeRef: null,
      prediction: '4350.00',
      actual: '4512.40',
      naiveValue: '4100.00',
      evaluatedAt: '2026-12-06T09:15:00.000Z',
    });
    // Un import tardío de 80.00 BOB: el trabajo del 2026-12-21 reevalúa con otro real y otro instante.
    await inWs(w1, () =>
      evaluations.upsertAll([
        evaluation(w1, {
          forecastRunId: first.forecastRunId,
          actual: '4592.40',
          evaluatedAt: '2026-12-21T09:15:00.000Z',
          firstEvaluatedAt: '2026-12-21T09:15:00.000Z',
        }),
      ]),
    );
    const rows = await inWs(w1, () => evaluations.list(w1, { scope: 'TOTAL_EXPENSE', monthsAhead: 1 }));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      actual: '4592.40',
      evaluatedAt: '2026-12-21T09:15:00.000Z',
      firstEvaluatedAt: '2026-12-06T09:15:00.000Z',
    });
  });

  it('[TC-FORECAST-ACCURACY-004] la clave admite una fila por periodo, serie, moneda y periodos hacia adelante (NULLS NOT DISTINCT)', async () => {
    await inWs(w2, () =>
      evaluations.upsertAll([
        evaluation(w2),
        evaluation(w2, { monthsAhead: 2 }),
        evaluation(w2, { currency: 'USD', scope: 'LIQUID_VARIABLE_OUTFLOW' }),
      ]),
    );
    await inWs(w2, () => evaluations.upsertAll([evaluation(w2, { prediction: '4400.00' })]));
    const rows = await inWs(w2, () => evaluations.list(w2, {}));
    expect(rows).toHaveLength(3);
    expect(rows.find((r) => r.scope === 'TOTAL_EXPENSE' && r.monthsAhead === 1)?.prediction).toBe('4400.00');
    const liquid = await inWs(w2, () =>
      evaluations.list(w2, { scope: 'LIQUID_VARIABLE_OUTFLOW', currency: 'USD' }),
    );
    expect(liquid).toHaveLength(1);
  });

  it('[TC-FORECAST-ACCURACY-004] las evaluaciones de otro workspace no se ven ni se reevalúan y sin contexto la RLS falla (PF002)', async () => {
    expect(await inWs(w1, () => evaluations.list(w1, { monthsAhead: 2 }))).toEqual([]);
    expect(await inWs(w1, () => evaluations.listByPeriods(w2, ['2026-11']))).toEqual([]);
    const code = await sqlState(() =>
      new PgForecastingUnitOfWork(app).runSystem(() => evaluations.list(w1, {})),
    );
    expect(code).toBe('PF002');
  });

  it('la API (pf_app) solo lee la evaluación: insertar con ese rol se rechaza', async () => {
    const code = await sqlState(() =>
      asUser(() => appUow.run(w1, () => evaluations.upsertAll([evaluation(w1, { period: '2026-10' })]))),
    );
    expect(code).toBe('42501');
    expect(await asUser(() => appUow.run(w1, () => evaluations.list(w1, {})))).toHaveLength(1);
  });

  it('[TC-FORECAST-ACCURACY-006] la retención purga las evaluaciones anteriores al periodo indicado y solo las del workspace', async () => {
    await inWs(w1, () =>
      evaluations.upsertAll([evaluation(w1, { period: '2024-01' }), evaluation(w1, { period: '2024-02' })]),
    );
    await inWs(w2, () => evaluations.upsertAll([evaluation(w2, { period: '2024-01' })]));
    expect(await inWs(w1, () => evaluations.purgeBefore(w1, '2024-12'))).toBe(2);
    expect((await inWs(w1, () => evaluations.list(w1, {}))).map((r) => r.period)).toEqual(['2026-11']);
    expect((await inWs(w2, () => evaluations.list(w2, {}))).map((r) => r.period)).toContain('2024-01');
  });
});
