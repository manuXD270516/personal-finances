import { describe, expect, it } from 'vitest';
import { esContext } from '../test-support';
import { applyDecision } from './logic';
import { PreviewRow, previewRowProps, previewRowPropsEqual, type PreviewRowProps } from './PreviewTable';
import type { ImportPreviewRow, ImportRowDecisionResult } from './types';

/**
 * Change refine-preview-interaction-cpu4 (D524). El proyecto no tiene entorno de DOM para componentes (sin jsdom ni
 * dependencias nuevas), así que el «contador de renders» se hace sobre lo que decide si React vuelve a dibujar una fila:
 * las propiedades que la tabla le pasa (`previewRowProps`) y la comparación de `memo` (`previewRowPropsEqual`). Una fila
 * se vuelve a dibujar si y solo si esa comparación da falso. El foco y el filtro se prueban en el E2E (inp.spec.ts).
 */
const f = esContext('Imports');
const bob = (amount: string) => ({ amount, currency: 'BOB' });
const ROWS = 2000;

const makeRows = (): readonly ImportPreviewRow[] =>
  Array.from({ length: ROWS }, (_, i) => {
    const duplicate = i % 5 === 0;
    return {
      id: `row-${i}`,
      lineNumber: i + 2,
      date: '2026-10-01',
      description: `COMPRA SINTETICA ${i}`,
      amount: bob('10.00'),
      direction: 'OUT',
      classification: duplicate ? 'DUPLICATE_PROBABLE' : 'NEW',
      decision: duplicate ? null : 'CREATE',
      issues: [],
      candidate: null,
      transactionId: null,
      failure: null,
    } satisfies ImportPreviewRow;
  });

const resultFor = (row: ImportPreviewRow): ImportRowDecisionResult => ({
  ...row,
  decision: 'SKIP',
  version: 2,
  counters: {
    rows: ROWS,
    newRows: 1600,
    alreadyImported: 0,
    probableDuplicates: 400,
    invalid: 0,
    toCreate: 1600,
    skipped: 1,
    excluded: 0,
    created: 0,
    failed: 0,
  },
});

const shared: Omit<PreviewRowProps, 'row' | 'busy'> = {
  f,
  status: 'AWAITING_REVIEW',
  canEdit: true,
  onDecide: () => undefined,
  renderExtras: undefined,
};

const propsOf = (rows: readonly ImportPreviewRow[], busyRowId: string | undefined) =>
  rows.map((r) => previewRowProps(r, shared, busyRowId));

/** Cuántas filas se volverían a dibujar al pasar de un estado de la pantalla al siguiente. */
function redrawn(before: readonly PreviewRowProps[], after: readonly PreviewRowProps[]): number {
  return after.filter((p, i) => !previewRowPropsEqual(before[i]!, p)).length;
}

describe('filas memorizadas de la vista previa (change refine-preview-interaction-cpu4)', () => {
  it('[TC-PLATFORM-PREVIEWCPU-004] la fila usa la comparación de propiedades de la tabla', () => {
    expect((PreviewRow as unknown as { compare: unknown }).compare).toBe(previewRowPropsEqual);
  });

  it('[TC-PLATFORM-PREVIEWCPU-004] con 2 000 filas, decidir una vuelve a dibujar solo esa fila', () => {
    const rows = makeRows();
    const target = rows[5]!;
    // 1) se marca la fila como ocupada; 2) llega el resultado y se actualiza por id; 3) se libera.
    const idle = propsOf(rows, undefined);
    const busy = propsOf(rows, target.id);
    expect(redrawn(idle, busy)).toBe(1);

    const decided = applyDecision(rows, resultFor(target));
    const done = propsOf(decided, target.id);
    expect(redrawn(busy, done)).toBe(1);
    expect(decided.filter((r, i) => r === rows[i])).toHaveLength(ROWS - 1);

    const released = propsOf(decided, undefined);
    expect(redrawn(done, released)).toBe(1);
  });

  it('[TC-PLATFORM-PREVIEWCPU-004] decidir tres filas seguidas registra las tres y no toca las demás', () => {
    const rows = makeRows();
    const first = rows.filter((r) => r.classification === 'DUPLICATE_PROBABLE').slice(0, 3);
    expect(first).toHaveLength(3);
    const after = first.reduce((acc, r) => applyDecision(acc, resultFor(r)), rows);
    for (const r of first) expect(after.find((x) => x.id === r.id)?.decision).toBe('SKIP');
    expect(after.filter((r, i) => r !== rows[i])).toHaveLength(3);
    expect(redrawn(propsOf(rows, undefined), propsOf(after, undefined))).toBe(3);
  });

  it('[TC-PLATFORM-PREVIEWCPU-004] cambiar un dato que la fila muestra la vuelve a dibujar (sin datos viejos)', () => {
    const rows = makeRows();
    const base = propsOf(rows, undefined)[7]!;
    const edited = previewRowProps({ ...rows[7]!, description: 'OTRA DESCRIPCION' }, shared, undefined);
    expect(previewRowPropsEqual(base, edited)).toBe(false);
    expect(previewRowPropsEqual(base, { ...base, canEdit: false })).toBe(false);
    expect(previewRowPropsEqual(base, { ...base, status: 'APPROVED' })).toBe(false);
    expect(previewRowPropsEqual(base, { ...base, f: { ...f } })).toBe(false);
    expect(previewRowPropsEqual(base, { ...base, renderExtras: () => null })).toBe(false);
    expect(previewRowPropsEqual(base, { ...base })).toBe(true);
  });
});
