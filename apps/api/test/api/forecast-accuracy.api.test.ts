/* eslint-disable @typescript-eslint/no-explicit-any -- cuerpos JSON de respuestas validadas contra el contrato */
import 'reflect-metadata';
import { randomBytes, randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join as pathJoin } from 'node:path';
import { createAuditRuntime } from '@pf/audit/interface/audit.module';
import {
  runForecastRunner,
  runForecastSchedule,
  type ForecastingRuntime,
} from '@pf/forecasting/interface/forecasting.module';
import { identityWorkspaceTimeZones } from '@pf/identity/interface/identity.module';
import { ApiContract } from '@pf/platform/api';
import { PgOutboxWriter } from '@pf/platform/events';
import { FixedClock, Instant, dec } from '@pf/shared-kernel';
import { SignJWT, exportJWK, generateKeyPair } from 'jose';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { resolveContractPath } from '../../src/api/api-conventions.js';
import { createApiRuntime, type ApiRuntime } from '../../src/api/create-api-runtime.js';
import { AUDIT_POLICIES, financeRuntimes, LIFECYCLE_MACHINES } from '../../src/identity/identity-wiring.js';
import { eventSchemaRegistry } from '../../src/runtime/event-contracts.js';
import { connect, inTx } from '../support/db.js';
import { apiConfig, baseEnv, capturingLogger, workerConfig } from '../support/harness.js';

// Precisión de los pronósticos frente al real por HTTP contra PostgreSQL real y un servicio `finance-ml` simulado
// (openspec add-forecast-accuracy, tareas 4.2 y 5.1): la corrida del 2026-11-01 pronostica 2026-11, el trabajo diario del
// 2026-12-06 lo evalúa con el real, un import tardío lo reevalúa el 2026-12-21, el aislamiento entre workspaces y la
// función deshabilitada. Las respuestas se validan contra el OpenAPI.
const deps = inject('deps');
const ISSUER = 'https://idp.test/realms/pfos';
const AUDIENCE = 'finance-api';
const contract = ApiContract.fromFile(resolveContractPath());
const clock = new FixedClock(Instant.parse('2026-11-05T16:00:00Z'));
const apiLog = capturingLogger('finance-api', 'api');
const workerLog = capturingLogger('finance-worker', 'worker');
const apiErrors = () =>
  JSON.stringify(apiLog.records().filter((r) => Number(r['level']) >= 50 || r['level'] === 'error'));

type Key = Awaited<ReturnType<typeof generateKeyPair>>['privateKey'];
let signingKey: Key;
let runtime: ApiRuntime;
let disabledRuntime: ApiRuntime;
let baseUrl: string;
let disabledUrl: string;
let worker: Pool;
let forecasting: ForecastingRuntime;
let fake: Server;

interface Reply {
  status: number;
  body: Record<string, any>;
  headers: Headers;
  text: string;
}

async function tokenFor(sub: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({
    iss: ISSUER,
    aud: AUDIENCE,
    sub,
    iat: now - 5,
    exp: now + 300,
    typ: 'Bearer',
    scope: 'openid pfos.api',
    email: `${sub}@pfos.test`,
    email_verified: true,
    name: sub,
  })
    .setProtectedHeader({ alg: 'RS256', kid: 'test-1', typ: 'JWT' })
    .sign(signingKey);
}

async function call(
  base: string,
  method: string,
  path: string,
  options: { token?: string; body?: unknown; headers?: Record<string, string> } = {},
): Promise<Reply> {
  const headers: Record<string, string> = { ...options.headers };
  if (options.token) headers['authorization'] = `Bearer ${options.token}`;
  let payload: string | undefined;
  if (options.body !== undefined) {
    payload = JSON.stringify(options.body);
    headers['content-type'] ??= 'application/json';
  }
  const res = await fetch(`${base}${path}`, { method, headers, ...(payload ? { body: payload } : {}) });
  const text = await res.text();
  let parsed: Record<string, any> = {};
  try {
    parsed = text ? (JSON.parse(text) as Record<string, any>) : {};
  } catch {
    /* cuerpo no JSON */
  }
  return { status: res.status, headers: res.headers, body: parsed, text };
}

async function user(sub: string, base = baseUrl) {
  const token = await tokenFor(sub);
  const me = await call(base, 'GET', '/api/v1/me', { token });
  expect(me.status).toBe(200);
  const memberships = me.body['memberships'] as { workspaceId: string }[];
  return { token, id: me.body['id'] as string, ws: memberships[0]!.workspaceId, base };
}
type User = Awaited<ReturnType<typeof user>>;
const W = (u: User) => `/api/v1/workspaces/${u.ws}`;

async function join(owner: User, member: User, role: 'EDITOR' | 'VIEWER'): Promise<User> {
  const app = await connect(deps.databaseUrl);
  try {
    await inTx(
      app,
      { userId: owner.id, workspaceId: owner.ws },
      () =>
        app.query(
          `INSERT INTO iam.workspace_membership (workspace_id, user_id, role, status) VALUES ($1, $2, $3, 'ACTIVE')`,
          [owner.ws, member.id, role],
        ),
      true,
    );
  } finally {
    await app.end();
  }
  return { ...member, ws: owner.ws };
}

const post = (u: User, path: string, body?: unknown, headers: Record<string, string> = {}) =>
  call(u.base, 'POST', `${W(u)}${path}`, {
    token: u.token,
    ...(body !== undefined ? { body } : {}),
    headers: { 'idempotency-key': randomUUID(), ...headers },
  });
const get = (u: User, path: string) => call(u.base, 'GET', `${W(u)}${path}`, { token: u.token });
const ok = async (r: Promise<Reply>, status = 201) => {
  const reply = await r;
  expect(reply.status, `${reply.text} ${apiErrors()}`).toBe(status);
  return reply.body;
};
const checked = (operation: string, status: number, r: Reply) => {
  expect(r.status, `${r.text} ${apiErrors()}`).toBe(status);
  expect(contract.validateResponse(operation, status, r.body), r.text).toEqual([]);
  return r.body;
};

const bob = (amount: string) => ({ amount, currency: 'BOB' });
const MONTHS = ['2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10'];

/** Workspace con 8 periodos terminados de gasto en una categoría (datos ficticios). */
async function scenario(label: string, months: readonly string[] = MONTHS) {
  const owner = await user(`kc-fc-${label}-${randomUUID()}`);
  const editor = await join(owner, await user(`kc-fc-${label}-ed-${randomUUID()}`), 'EDITOR');
  const viewer = await join(owner, await user(`kc-fc-${label}-vw-${randomUUID()}`), 'VIEWER');
  const account = (
    await ok(
      post(owner, '/accounts', {
        name: 'Banco BOB',
        type: 'BANK',
        currency: 'BOB',
        openingBalance: { amount: bob('20000.00'), date: '2026-01-01' },
      }),
    )
  )['id'] as string;
  const group = (await ok(post(owner, '/category-groups', { name: 'Vida diaria', kind: 'EXPENSE' })))[
    'id'
  ] as string;
  const category = (await ok(post(owner, '/categories', { groupId: group, name: 'Restaurantes' })))[
    'id'
  ] as string;
  await ok(post(owner, '/periods', { through: '2027-03-31' }), 200);
  for (const [i, m] of months.entries()) {
    const amount = (900 + i * 25).toFixed(2);
    await ok(
      post(owner, '/transactions', {
        kind: 'EXPENSE',
        transactionDate: `${m}-10`,
        accountId: account,
        amount: bob(amount),
        splits: [{ amount: bob(amount), categoryId: category }],
      }),
    );
  }
  return { owner, editor, viewer, category, group };
}

/** Servicio `finance-ml` simulado: responde un pronóstico válido por cada serie pedida (o 503 si está caído). */
function startFakeService(token: string): Promise<{ server: Server; url: string }> {
  return new Promise((resolve) => {
    const server = createServer((req, res) => {
      let raw = '';
      req.on('data', (c) => (raw += c));
      req.on('end', () => {
        if (req.headers['authorization'] !== `Bearer ${token}`) {
          res.writeHead(401).end('{}');
          return;
        }
        const body = JSON.parse(raw) as {
          requestId: string;
          series: {
            ref: string;
            scale: number;
            horizon: number;
            points: { period: string; value: string }[];
          }[];
        };
        const shift = (p: string, n: number) => {
          const [y, m] = p.split('-').map(Number) as [number, number];
          const i = y * 12 + (m - 1) + n;
          return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
        };
        const response = {
          schemaVersion: '1',
          requestId: body.requestId,
          serviceVersion: '0.1.0',
          durationMs: 3,
          results: body.series.map((s) => {
            const last = Math.round(Number(s.points.at(-1)!.value));
            const f = (n: number) => n.toFixed(s.scale);
            return {
              ref: s.ref,
              status: 'OK',
              error: null,
              model: { name: 'mean_last_n', version: '1', selectedBy: 'fixed' },
              baseline: { method: 'MEAN_LAST_N', n: 6 },
              points: Array.from({ length: s.horizon }, (_, i) => ({
                period: shift(s.points.at(-1)!.period, i + 1),
                monthsAhead: i + 1,
                prediction: f(last),
                lower80: f(last * 0.9),
                upper80: f(last * 1.1),
                lower95: f(last * 0.8),
                upper95: f(last * 1.2),
                baselineValue: f(last),
              })),
            };
          }),
        };
        res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(response));
      });
    });
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      resolve({
        server,
        url: `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`,
      });
    });
  });
}

const runWorker = () => runForecastRunner(forecasting, workerLog.logger);

beforeAll(async () => {
  worker = new Pool({ connectionString: deps.workerDatabaseUrl, max: 6 });
  const pair = await generateKeyPair('RS256', { extractable: true });
  signingKey = pair.privateKey;
  const jwk = { ...(await exportJWK(pair.publicKey)), kid: 'test-1', alg: 'RS256', use: 'sig' };
  const identity = {
    jwt: { issuer: ISSUER, audience: AUDIENCE, requiredScope: 'pfos.api', jwks: { keys: [jwk] } },
  };
  const serviceToken = randomBytes(32).toString('hex');
  const started = await startFakeService(serviceToken);
  fake = started.server;
  const tokenFile = pathJoin(mkdtempSync(pathJoin(tmpdir(), 'pf-ml-')), 'ml-service-token');
  writeFileSync(tokenFile, serviceToken);

  runtime = await createApiRuntime(apiConfig(baseEnv(deps, { FORECASTING_ENABLED: 'true' })), apiLog.logger, {
    clock,
    identity,
  });
  baseUrl = await runtime.listen(0, '127.0.0.1');
  disabledRuntime = await createApiRuntime(apiConfig(baseEnv(deps)), apiLog.logger, { clock, identity });
  disabledUrl = await disabledRuntime.listen(0, '127.0.0.1');

  // Composición del worker (pf_worker): la misma que create-worker-runtime, con el servicio simulado.
  const audit = createAuditRuntime({
    pool: worker,
    clock,
    policies: AUDIT_POLICIES,
    timeZones: identityWorkspaceTimeZones(worker),
    machines: LIFECYCLE_MACHINES,
  });
  const finance = financeRuntimes({
    pool: worker,
    clock,
    audit: audit.port,
    lifecycle: audit.lifecycle,
    lifecycleQuery: audit.lifecycleQuery,
    history: audit.history,
    logger: workerLog.logger,
    config: workerConfig(
      baseEnv(deps, {
        FORECASTING_ENABLED: 'true',
        FORECASTING_SERVICE_URL: started.url,
        FORECASTING_SERVICE_TOKEN_FILE: tokenFile,
      }),
    ),
    outbox: new PgOutboxWriter(eventSchemaRegistry()),
  });
  forecasting = finance.forecasting;
}, 240_000);

afterAll(async () => {
  await runtime?.close();
  await disabledRuntime?.close();
  await worker?.end();
  await new Promise((r) => fake?.close(r));
});

/** Termina las corridas activas del workspace (el worker las procesa hasta que no quede ninguna pendiente). */
async function drain(): Promise<void> {
  for (let i = 0; i < 20; i += 1) {
    const out = await runWorker();
    if (out.kind === 'IDLE') return;
  }
}

describe('evaluación de la precisión (add-forecast-accuracy)', () => {
  let s: Awaited<ReturnType<typeof scenario>>;
  let other: Awaited<ReturnType<typeof scenario>>;
  let account: string;
  let predicted: string;
  const expenseOn = (date: string, amount: string) =>
    ok(
      post(s.owner, '/transactions', {
        kind: 'EXPENSE',
        transactionDate: date,
        accountId: account,
        amount: bob(amount),
        splits: [{ amount: bob(amount), categoryId: s.category }],
      }),
    );
  const total = (accuracy: Record<string, any>) =>
    (accuracy['series'] as any[]).find((x) => x.scope === 'TOTAL_EXPENSE' && x.scopeRef === null);
  const absDiff = (a: string, b: string) => dec(a).minus(dec(b)).abs().toFixed(2);

  beforeAll(async () => {
    clock.set(Instant.parse('2026-11-01T09:15:00Z'));
    s = await scenario('acc');
    other = await scenario('acc-other');
    const accounts = checked('listAccounts', 200, await get(s.owner, '/accounts'));
    account = ((accounts['data'] ?? accounts['items']) as any[])[0].id as string;
    await ok(post(s.editor, '/forecasts'), 202);
    await ok(post(other.editor, '/forecasts'), 202);
    await drain();
    const latest = checked('getLatestForecast', 200, await get(s.viewer, '/forecasts/latest'));
    const totalSeries = (latest['series'] as any[]).find((x) => x.scope === 'TOTAL_EXPENSE');
    predicted = totalSeries.points.find((p: any) => p.period === '2026-11').prediction.amount as string;
    clock.set(Instant.parse('2026-11-20T15:00:00Z'));
    await expenseOn('2026-11-12', '1000.00');
    await ok(
      post(other.owner, '/transactions', {
        kind: 'EXPENSE',
        transactionDate: '2026-11-12',
        accountId: (
          (
            (checked('listAccounts', 200, await get(other.owner, '/accounts')) as any)['data'] as any[]
          )[0] as any
        ).id,
        amount: bob('700.00'),
        splits: [{ amount: bob('700.00'), categoryId: other.category }],
      }),
    );
  }, 300_000);

  it('[TC-FORECAST-ACCURACY-004] sin evaluaciones el trabajo del 2026-12-05 no evalúa y la lista de precisión está vacía', async () => {
    clock.set(Instant.parse('2026-12-05T09:15:00Z'));
    const summary = await runForecastSchedule(forecasting, workerLog.logger, 'manual');
    expect(summary.evaluated).toBe(0);
    await drain();
    const accuracy = checked('getForecastAccuracy', 200, await get(s.viewer, '/forecasts/accuracy'));
    expect(accuracy['series']).toEqual([]);
    const latest = checked('getLatestForecast', 200, await get(s.viewer, '/forecasts/latest'));
    expect((latest['series'] as any[]).every((x) => x.accuracy === null)).toBe(true);
  });

  it('[TC-FORECAST-ACCURACY-001] [TC-FORECAST-ACCURACY-003] el trabajo del 2026-12-06 evalúa 2026-11 y la API informa el error absoluto del gasto total', async () => {
    clock.set(Instant.parse('2026-12-06T09:15:00Z'));
    const summary = await runForecastSchedule(forecasting, workerLog.logger, 'manual');
    expect(summary.evaluated).toBeGreaterThanOrEqual(1);
    await drain();
    const accuracy = checked('getForecastAccuracy', 200, await get(s.viewer, '/forecasts/accuracy'));
    const row = total(accuracy);
    expect(row).toMatchObject({ currency: 'BOB', degraded: false });
    expect(row.byMonthsAhead[0]).toMatchObject({
      monthsAhead: 1,
      periods: 1,
      mae: { amount: absDiff('1000.00', predicted), currency: 'BOB' },
    });
    const latest = checked('getLatestForecast', 200, await get(s.viewer, '/forecasts/latest'));
    const series = (latest['series'] as any[]).find((x) => x.scope === 'TOTAL_EXPENSE');
    expect(series.accuracy).toMatchObject({ periods: 1, degraded: false });
  });

  it('[TC-FORECAST-ACCURACY-005] un import tardío de 80.00 reevalúa 2026-11 en el trabajo del 2026-12-21', async () => {
    clock.set(Instant.parse('2026-12-20T15:00:00Z'));
    await expenseOn('2026-11-25', '80.00');
    clock.set(Instant.parse('2026-12-21T09:15:00Z'));
    await runForecastSchedule(forecasting, workerLog.logger, 'manual');
    await drain();
    const accuracy = checked('getForecastAccuracy', 200, await get(s.viewer, '/forecasts/accuracy'));
    expect(total(accuracy).byMonthsAhead[0].mae.amount).toBe(absDiff('1080.00', predicted));
  });

  it('[TC-REPORTING-ACCURACY-001] el reporte 16 muestra real, esperado, intervalo y error de 2026-11 con los indicadores', async () => {
    const reply = await get(s.viewer, '/reports/forecast-vs-actual');
    const report = checked('getForecastVsActualReport', 200, reply);
    expect(report).toMatchObject({
      status: 'AVAILABLE',
      scope: 'TOTAL_EXPENSE',
      scopeRef: null,
      currency: 'BOB',
      monthsAhead: 1,
      firstEvaluation: null,
    });
    const rows = report['rows'] as any[];
    const row = rows.find((r) => r.period === '2026-11');
    expect(row.actual).toEqual(bob('1080.00'));
    expect(row.prediction).toEqual(bob(predicted));
    expect(row.error).toEqual(bob(dec('1080.00').minus(dec(predicted)).toFixed(2)));
    expect(row.absError.amount).toBe(absDiff('1080.00', predicted));
    expect(typeof row.inInterval80).toBe('boolean');
    expect(row.model.name).toBeTruthy();
    expect(report['indicators']).toMatchObject({ periods: 1, degraded: false });
    expect(report['indicators'].mae.amount).toBe(absDiff('1080.00', predicted));
    expect(report['meta'].generatedAt).toMatch(/Z$/u);
  });

  it('[TC-REPORTING-ACCURACY-002] el reporte 16 se exporta en CSV con BOM, coma y punto decimal, una fila por periodo', async () => {
    const reply = await get(s.viewer, '/reports/forecast-vs-actual?format=csv');
    expect(reply.status, reply.text).toBe(200);
    expect(reply.headers.get('content-type')).toContain('text/csv');
    expect(reply.headers.get('content-disposition')).toContain('attachment');
    const lines = reply.text
      .replace(/^\uFEFF/u, '')
      .trim()
      .split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('period');
    expect(lines[1]).toMatch(/^2026-11,TOTAL_EXPENSE,/u);
    expect(lines[1]).toContain('1080.00');
  });

  it('[TC-REPORTING-ACCURACY-005] el catálogo informa los 16 reportes disponibles, el 16 con su vista', async () => {
    const reply = await get(s.viewer, '/reports/catalog');
    const catalog = checked('getReportCatalog', 200, reply);
    const reports = catalog['reports'] as any[];
    expect(reports.filter((r) => r.status === 'AVAILABLE')).toHaveLength(16);
    expect(reports[15]).toMatchObject({
      reportId: 'FORECAST_VS_ACTUAL',
      status: 'AVAILABLE',
      endpoint: '/reports/forecast-vs-actual',
      viewPath: '/reportes/pronostico-vs-real',
      plannedIn: null,
    });
  });

  it('[TC-REPORTING-ACCURACY-001] un alcance desconocido o monthsAhead fuera de 1 a 12 responden 400 INVALID_FILTER', async () => {
    for (const query of ['scope=NOPE', 'monthsAhead=13', 'monthsAhead=0', 'from=2026-1']) {
      const reply = await get(s.viewer, `/reports/forecast-vs-actual?${query}`);
      expect(reply.status, `${query} ${reply.text}`).toBe(400);
      expect(reply.body['code'] ?? reply.body['error']?.['code'], query).toBe('INVALID_FILTER');
    }
  });

  it('[TC-FORECAST-ACCURACY-004] la evaluación de un workspace no aparece en otro', async () => {
    const mine = checked('getForecastAccuracy', 200, await get(other.viewer, '/forecasts/accuracy'));
    const row = total(mine);
    expect(row.byMonthsAhead[0].periods).toBe(1);
    // El real de 'other' es 700.00: su error no se mezcla con el de 's' (1080.00).
    const theirs = checked('getLatestForecast', 200, await get(other.viewer, '/forecasts/latest'));
    const point = (theirs['series'] as any[]).find((x) => x.scope === 'TOTAL_EXPENSE');
    expect(point.accuracy.periods).toBe(1);
    expect(row.byMonthsAhead[0].mae.amount).not.toBe(
      total(checked('getForecastAccuracy', 200, await get(s.viewer, '/forecasts/accuracy'))).byMonthsAhead[0]
        .mae.amount,
    );
  });

  it('[TC-REPORTING-ACCURACY-006] con la función deshabilitada la consulta de precisión devuelve la lista vacía', async () => {
    const owner = await user(`kc-fc-acc-off-${randomUUID()}`, disabledUrl);
    const reply = await call(disabledUrl, 'GET', `/api/v1/workspaces/${owner.ws}/forecasts/accuracy`, {
      token: owner.token,
    });
    checked('getForecastAccuracy', 200, reply);
    expect(reply.body['series']).toEqual([]);
  });

  it('[TC-REPORTING-ACCURACY-006] con la función deshabilitada el reporte 16 responde DISABLED sin cifras', async () => {
    const owner = await user(`kc-fc-acc-off2-${randomUUID()}`, disabledUrl);
    const reply = await call(
      disabledUrl,
      'GET',
      `/api/v1/workspaces/${owner.ws}/reports/forecast-vs-actual`,
      {
        token: owner.token,
      },
    );
    const report = checked('getForecastVsActualReport', 200, reply);
    expect(report).toMatchObject({ status: 'DISABLED', rows: [], firstEvaluation: null });
    expect(report['indicators']).toMatchObject({ mae: null, periods: 0 });
  });
});
