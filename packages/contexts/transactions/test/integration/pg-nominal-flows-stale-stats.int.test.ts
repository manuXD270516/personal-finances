import { randomUUID } from 'node:crypto';
import { PgUnitOfWork, requireSqlExecutor, unitOfWorkKysely } from '@pf/platform/api';
import { currency, Money } from '@pf/shared-kernel';
import { sql } from 'kysely';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { Transaction } from '../../src/domain/index.js';
import {
  nominalFlowsStatement,
  PgNominalFlowQuery,
  withHashJoins,
} from '../../src/infrastructure/pg-nominal-flows.js';
import {
  PgTransactionRepository,
  PgTransactionsUnitOfWork,
  pgCurrencyCatalog,
} from '../../src/infrastructure/pg-transactions.js';

// fix-budget-risk-perf (TC-TRANSACTIONS-SPLIT-008): la lectura agregada de porciones no depende de las estadísticas del
// planificador. Escenario del nightly: un workspace grande ya analizado y otro creado después, sin ANALYZE (autovacuum
// apagado en las dos tablas durante la prueba). El planificador estima 1 fila para el workspace nuevo y, sin la guarda,
// elige un `Nested Loop` con `Join Filter` (porciones × transacciones del rango comparaciones).
declare module 'vitest' {
  export interface ProvidedContext {
    deps: { readonly databaseUrl: string; readonly migratorUrl: string; readonly workerDatabaseUrl: string };
  }
}

const deps = inject('deps');
const BOB = currency('BOB', 2);
const bob = (v: string) => Money.parse(v, BOB);
const BIG = 3000;
const NEW = 3000;
const CATEGORIES = Array.from({ length: 30 }, () => randomUUID());
const TABLES = ['txn.transaction', 'txn.transaction_split'] as const;
const bigWs = randomUUID();
const newWs = randomUUID();
const banco = randomUUID();
const repo = new PgTransactionRepository();
let app: Pool;
let migrator: Pool;
let uow: PgUnitOfWork;
let u1: string;
let flows: PgNominalFlowQuery;
const range = { dateFrom: '2026-11-01', dateTo: '2026-11-30' } as const;
/** Oráculo por construcción: la suma por (fecha, categoría) de lo que el test insertó en el workspace nuevo. */
const expected = new Map<string, number>();

const inWs = <T>(id: string, fn: () => Promise<T>) => uow.run({ userId: u1, workspaceId: id }, fn);

async function insertExpense(workspace: string, i: number, track: boolean): Promise<void> {
  const date = `2026-11-${String(1 + (i % 28)).padStart(2, '0')}`;
  const category = CATEGORIES[i % CATEGORIES.length]!;
  const amount = bob(`${5 + (i % 7)}.00`);
  const tx = Transaction.record({
    id: randomUUID(),
    workspaceId: workspace,
    accountId: banco,
    accountNature: 'ASSET',
    accountCurrency: 'BOB',
    defaultCategoryId: category,
    defaultSplitId: randomUUID(),
    kind: 'EXPENSE',
    businessDate: date,
    amount,
    splits: [{ id: randomUUID(), amount, categoryId: category }],
  });
  if (tx.needsEntry) tx.attachEntry(randomUUID());
  await inWs(workspace, () => repo.insert(tx));
  if (track) {
    const key = `${date}|${category}`;
    expected.set(key, (expected.get(key) ?? 0) + 5 + (i % 7));
  }
}

/** Inserta con a lo sumo `width` unidades de trabajo en vuelo (cada una usa su propio cliente del pool). */
async function pooled(count: number, width: number, task: (i: number) => Promise<void>): Promise<void> {
  let next = 0;
  await Promise.all(
    Array.from({ length: width }, async () => {
      while (next < count) {
        const i = next;
        next += 1;
        await task(i);
      }
    }),
  );
}

interface PlanNode {
  'Node Type': string;
  'Join Filter'?: string;
  'Rows Removed by Join Filter'?: number;
  Plans?: PlanNode[];
}

const walk = (node: PlanNode, out: PlanNode[] = []): PlanNode[] => {
  out.push(node);
  for (const child of node.Plans ?? []) walk(child, out);
  return out;
};

/** Plan ejecutado (EXPLAIN ANALYZE) de la sentencia de `summarizeNominalFlows` del workspace nuevo. */
async function plannedNodes(guarded: boolean): Promise<PlanNode[]> {
  const { statement } = nominalFlowsStatement({ workspaceId: newWs, ...range });
  const explain = async () => {
    const result = await sql<{ 'QUERY PLAN': { Plan: PlanNode }[] }>`
      EXPLAIN (ANALYZE, FORMAT JSON) ${statement}`.execute(unitOfWorkKysely());
    return walk(result.rows[0]!['QUERY PLAN'][0]!.Plan);
  };
  return inWs(newWs, () => (guarded ? withHashJoins(explain) : explain()));
}

const removedByJoinFilter = (nodes: readonly PlanNode[]) =>
  nodes.reduce((n, node) => n + (node['Rows Removed by Join Filter'] ?? 0), 0);

beforeAll(async () => {
  app = new Pool({ connectionString: deps.databaseUrl, max: 4 });
  migrator = new Pool({ connectionString: deps.migratorUrl, max: 2 });
  uow = new PgUnitOfWork(app);
  flows = new PgNominalFlowQuery(new PgTransactionsUnitOfWork(app), pgCurrencyCatalog);
  const { rows } = await migrator.query<{ id: string }>(
    `SELECT iam.provision_user('https://idp.test/txn', $1, $2, 'U1') AS id`,
    [`sub-stale-${randomUUID()}`, `stale-${randomUUID()}@demo.pfos.test`],
  );
  u1 = rows[0]!.id;
  for (const id of [bigWs, newWs]) {
    await uow.run({ userId: u1, workspaceId: id }, async () => {
      await requireSqlExecutor().query(
        `INSERT INTO iam.workspace (id, name, base_currency, time_zone, locale) VALUES ($1, 'Stale', 'BOB', 'America/La_Paz', 'es-BO')`,
        [id],
      );
      await requireSqlExecutor().query(
        `INSERT INTO iam.workspace_membership (workspace_id, user_id, role) VALUES ($1, $2, 'OWNER')`,
        [id, u1],
      );
    });
  }
  // Sin autovacuum durante la prueba: las estadísticas quedan como las deja el ANALYZE manual, no el azar del demonio.
  for (const t of TABLES) await migrator.query(`ALTER TABLE ${t} SET (autovacuum_enabled = false)`);
  await pooled(BIG, 4, (i) => insertExpense(bigWs, i, false));
  for (const t of TABLES) await migrator.query(`ANALYZE ${t}`);
  await pooled(NEW, 4, (i) => insertExpense(newWs, i, true));
}, 300_000);

afterAll(async () => {
  for (const t of TABLES) await migrator?.query(`ALTER TABLE ${t} RESET (autovacuum_enabled)`);
  await app?.end();
  await migrator?.end();
});

describe('summarizeNominalFlows con estadísticas desactualizadas', () => {
  // El plan sin la guarda depende de las estadísticas de toda la base, que en CI comparten otros archivos de la suite
  // (ANALYZE y datos ajenos): si el escenario no se reproduce, la prueba se omite con el motivo en vez de fallar. Las
  // aserciones que protegen el arreglo son las de los casos con la guarda.
  it('[TC-TRANSACTIONS-SPLIT-008] escenario: sin la guarda, el workspace nuevo recibe un Nested Loop con Join Filter (cientos de miles de comparaciones)', async (ctx) => {
    const nodes = await plannedNodes(false);
    const reproduced = nodes.some((n) => n['Node Type'] === 'Nested Loop' && n['Join Filter'] !== undefined);
    if (!reproduced) {
      ctx.skip(
        `el planificador no eligió el Nested Loop sin la guarda en este entorno (${nodes.map((n) => n['Node Type']).join(' > ')})`,
      );
      return;
    }
    expect(removedByJoinFilter(nodes)).toBeGreaterThan(100_000);
  }, 120_000);

  it('[TC-TRANSACTIONS-SPLIT-008] con la guarda la unión no es por bucle: ninguna comparación descartada por Join Filter', async () => {
    const nodes = await plannedNodes(true);
    expect(nodes.some((n) => n['Node Type'] === 'Nested Loop')).toBe(false);
    expect(removedByJoinFilter(nodes)).toBe(0);
  }, 120_000);

  it('[TC-TRANSACTIONS-SPLIT-008] devuelve exactamente la suma por (fecha, categoría) de lo insertado', async () => {
    const rows = await flows.summarizeNominalFlows({ workspaceId: newWs, ...range });
    const actual = new Map(
      rows.map((r) => [`${r.businessDate}|${r.categoryId}`, bob(r.amount.amount).toJSON().amount]),
    );
    const expectedAmounts = new Map([...expected].map(([k, v]) => [k, bob(String(v)).toJSON().amount]));
    expect(rows.every((r) => r.nature === 'EXPENSE' && r.amount.currency === 'BOB')).toBe(true);
    expect(actual).toEqual(expectedAmounts);
    expect(rows.map((r) => r.businessDate)).toEqual([...rows.map((r) => r.businessDate)].sort());
  }, 120_000);

  it('[TC-TRANSACTIONS-SPLIT-008] la configuración vuelve a su valor por omisión al terminar la sentencia', async () => {
    const seen = await inWs(newWs, async () => {
      await withHashJoins(async () => {
        const inside = await sql<{ v: string }>`SELECT current_setting('enable_nestloop') AS v`.execute(
          unitOfWorkKysely(),
        );
        expect(inside.rows[0]!.v).toBe('off');
      });
      const after = await sql<{ v: string }>`SELECT current_setting('enable_nestloop') AS v`.execute(
        unitOfWorkKysely(),
      );
      return after.rows[0]!.v;
    });
    expect(seen).toBe('on');
  }, 60_000);
});
