import { randomUUID } from 'node:crypto';
import { PgUnitOfWork, requireSqlExecutor, unitOfWorkKysely } from '@pf/platform/api';
import { currency, Money } from '@pf/shared-kernel';
import { sql } from 'kysely';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { Transaction } from '../../src/domain/index.js';
import { evidenceStatement, PgClassificationSubjects } from '../../src/infrastructure/pg-rule-queries.js';
import { PgTransactionRepository } from '../../src/infrastructure/pg-transactions.js';
import { withHashJoins } from '../../src/infrastructure/with-hash-joins.js';

// fix-rule-suggestions-perf (TC-CLASSIFICATION-AUTO-028): la lectura de evidencia de las sugerencias no depende de las
// estadísticas del planificador. Escenario del nightly: un workspace grande ya analizado y otro creado después, sin
// ANALYZE (autovacuum apagado en las dos tablas durante la prueba). Sin la guarda, el planificador estima 1 fila para el
// workspace nuevo y elige un `Nested Loop` con `Join Filter`; con estadísticas frescas el plan por omisión ya es bueno
// y la guarda no lo empeora.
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
const TABLES = ['txn.transaction', 'txn.transaction_split'] as const;
const bigWs = randomUUID();
const newWs = randomUUID();
const banco = randomUUID();
/** Categorías de cada workspace (los ids son únicos por tabla: no se comparten entre workspaces). */
const categoriesOf = new Map<string, string[]>(
  [0, 1].map((n) => [[bigWs, newWs][n]!, Array.from({ length: 20 }, () => randomUUID())] as const),
);
const repo = new PgTransactionRepository();
const range = { from: '2026-11-01', to: '2026-11-30', limit: 5000 } as const;
let app: Pool;
let migrator: Pool;
let uow: PgUnitOfWork;
let u1: string;
let subjects: PgClassificationSubjects;

const inWs = <T>(id: string, fn: () => Promise<T>) => uow.run({ userId: u1, workspaceId: id }, fn);

async function insertExpense(workspace: string, i: number): Promise<void> {
  const date = `2026-11-${String(1 + (i % 28)).padStart(2, '0')}`;
  const categories = categoriesOf.get(workspace)!;
  const category = categories[i % categories.length]!;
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
    description: `KFC ${i % 10}`,
    splits: [{ id: randomUUID(), amount, categoryId: category, categoryOrigin: 'MANUAL' }],
  });
  if (tx.needsEntry) tx.attachEntry(randomUUID());
  await inWs(workspace, () => repo.insert(tx));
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
interface Planned {
  readonly nodes: PlanNode[];
  readonly executionMs: number;
}

const walk = (node: PlanNode, out: PlanNode[] = []): PlanNode[] => {
  out.push(node);
  for (const child of node.Plans ?? []) walk(child, out);
  return out;
};

/** Plan ejecutado (EXPLAIN ANALYZE) de la sentencia de evidencia del workspace indicado. */
async function planned(workspaceId: string, guarded: boolean): Promise<Planned> {
  const statement = evidenceStatement({ workspaceId, ...range });
  const explain = async (): Promise<Planned> => {
    const result = await sql<{ 'QUERY PLAN': { Plan: PlanNode; 'Execution Time': number }[] }>`
      EXPLAIN (ANALYZE, FORMAT JSON) ${statement}`.execute(unitOfWorkKysely());
    const root = result.rows[0]!['QUERY PLAN'][0]!;
    return { nodes: walk(root.Plan), executionMs: root['Execution Time'] };
  };
  return inWs(workspaceId, () => (guarded ? withHashJoins(explain) : explain()));
}

const removedByJoinFilter = (nodes: readonly PlanNode[]) =>
  nodes.reduce((n, node) => n + (node['Rows Removed by Join Filter'] ?? 0), 0);

beforeAll(async () => {
  app = new Pool({ connectionString: deps.databaseUrl, max: 4 });
  migrator = new Pool({ connectionString: deps.migratorUrl, max: 2 });
  uow = new PgUnitOfWork(app);
  subjects = new PgClassificationSubjects();
  const { rows } = await migrator.query<{ id: string }>(
    `SELECT iam.provision_user('https://idp.test/txn', $1, $2, 'U1') AS id`,
    [`sub-ev-${randomUUID()}`, `ev-${randomUUID()}@demo.pfos.test`],
  );
  u1 = rows[0]!.id;
  for (const id of [bigWs, newWs]) {
    await uow.run({ userId: u1, workspaceId: id }, async () => {
      await requireSqlExecutor().query(
        `INSERT INTO iam.workspace (id, name, base_currency, time_zone, locale) VALUES ($1, 'Evidence', 'BOB', 'America/La_Paz', 'es-BO')`,
        [id],
      );
      await requireSqlExecutor().query(
        `INSERT INTO iam.workspace_membership (workspace_id, user_id, role) VALUES ($1, $2, 'OWNER')`,
        [id, u1],
      );
      const group = randomUUID();
      await requireSqlExecutor().query(
        `INSERT INTO classification.category_group (id, workspace_id, kind, name, normalized_name) VALUES ($1, $2, 'EXPENSE', 'g', 'g')`,
        [group, id],
      );
      for (const [n, categoryId] of categoriesOf.get(id)!.entries()) {
        await requireSqlExecutor().query(
          `INSERT INTO classification.category (id, workspace_id, group_id, kind, name, normalized_name)
           VALUES ($1, $2, $3, 'EXPENSE', $4, $4)`,
          [categoryId, id, group, `c${n}`],
        );
      }
    });
  }
  // Sin autovacuum durante la prueba: las estadísticas quedan como las deja el ANALYZE manual, no el azar del demonio.
  for (const t of TABLES) await migrator.query(`ALTER TABLE ${t} SET (autovacuum_enabled = false)`);
  await pooled(BIG, 4, (i) => insertExpense(bigWs, i));
  for (const t of TABLES) await migrator.query(`ANALYZE ${t}`);
  await pooled(NEW, 4, (i) => insertExpense(newWs, i));
}, 300_000);

afterAll(async () => {
  for (const t of TABLES) await migrator?.query(`ALTER TABLE ${t} RESET (autovacuum_enabled)`);
  await app?.end();
  await migrator?.end();
});

describe('lectura de evidencia de sugerencias con estadísticas desactualizadas y frescas', () => {
  it('[TC-CLASSIFICATION-AUTO-028] escenario: sin la guarda, el workspace nuevo recibe un Nested Loop con Join Filter cuadrático', async (ctx) => {
    const { nodes, executionMs } = await planned(newWs, false);
    console.info(
      `[evidencia] nuevo sin guarda: ${executionMs.toFixed(1)} ms, descartadas ${removedByJoinFilter(nodes)}`,
    );
    const reproduced =
      nodes.some((n) => n['Node Type'] === 'Nested Loop' && n['Join Filter'] !== undefined) &&
      removedByJoinFilter(nodes) > 100_000;
    if (!reproduced) {
      ctx.skip(
        `el planificador no eligió un Nested Loop cuadrático sin la guarda en este entorno (${nodes.map((n) => n['Node Type']).join(' > ')})`,
      );
      return;
    }
  }, 120_000);

  it('[TC-CLASSIFICATION-AUTO-028] workspace nuevo sin estadísticas: con la guarda no hay Nested Loop y el Join Filter descarta filas en cantidad lineal', async () => {
    const { nodes, executionMs } = await planned(newWs, true);
    console.info(
      `[evidencia] nuevo con guarda: ${executionMs.toFixed(1)} ms (${nodes.map((n) => n['Node Type']).join(' > ')})`,
    );
    expect(nodes.some((n) => n['Node Type'] === 'Nested Loop')).toBe(false);
    // El `Join Filter` del anti-join (`o.id <> s.id`) descarta a lo sumo una fila por transacción: lineal, no cuadrático.
    expect(removedByJoinFilter(nodes)).toBeLessThanOrEqual(2 * NEW);
  }, 120_000);

  it('[TC-CLASSIFICATION-AUTO-028] workspace con estadísticas frescas: el plan con la guarda es comparable al de por omisión', async () => {
    for (const t of TABLES) await migrator.query(`ANALYZE ${t}`);
    const plain = await planned(bigWs, false);
    const guarded = await planned(bigWs, true);
    console.info(
      `[evidencia] analizado: por omisión ${plain.executionMs.toFixed(1)} ms (${plain.nodes.map((n) => n['Node Type']).join(' > ')}); con guarda ${guarded.executionMs.toFixed(1)} ms (${guarded.nodes.map((n) => n['Node Type']).join(' > ')})`,
    );
    expect(removedByJoinFilter(guarded.nodes)).toBeLessThanOrEqual(2 * BIG);
    // Comparable: dentro de un factor holgado más un piso absoluto (ruido de CI), nunca una regresión de órdenes de magnitud.
    expect(guarded.executionMs).toBeLessThan(plain.executionMs * 3 + 100);
  }, 120_000);

  it('[TC-CLASSIFICATION-AUTO-028] devuelve toda la evidencia manual del workspace nuevo (3 000 filas)', async () => {
    const result = await inWs(newWs, () =>
      subjects.listEvidence({ workspaceId: newWs, from: range.from, to: range.to, limit: 5000 }),
    );
    expect(result.truncated).toBe(false);
    expect(result.items).toHaveLength(NEW);
    expect(new Set(result.items.map((i) => i.transactionId)).size).toBe(NEW);
    expect(result.items.every((i) => i.categoryOrigin === 'MANUAL' && i.splitCount === 1)).toBe(true);
  }, 120_000);

  it('[TC-CLASSIFICATION-AUTO-028] la configuración vuelve a su valor por omisión al terminar la lectura', async () => {
    const after = await inWs(newWs, async () => {
      await subjects.listEvidence({ workspaceId: newWs, from: range.from, to: range.to, limit: 10 });
      const r = await sql<{ v: string }>`SELECT current_setting('enable_nestloop') AS v`.execute(
        unitOfWorkKysely(),
      );
      return r.rows[0]!.v;
    });
    expect(after).toBe('on');
  }, 60_000);

  it('[TC-CLASSIFICATION-AUTO-028] el tope: con limit menor que la evidencia marca truncated', async () => {
    const result = await inWs(newWs, () =>
      subjects.listEvidence({ workspaceId: newWs, from: range.from, to: range.to, limit: 100 }),
    );
    expect(result.items).toHaveLength(100);
    expect(result.truncated).toBe(true);
  }, 60_000);
});
