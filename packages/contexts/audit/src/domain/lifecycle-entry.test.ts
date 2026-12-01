import { Instant } from '@pf/shared-kernel';
import { describe, expect, it } from 'vitest';
import { AuditActor } from './audit-actor.js';
import { lifecycleEntry, type LifecycleEntry } from './lifecycle-entry.js';

const U = '11111111-1111-4111-8111-111111111111';
const OP = '22222222-2222-4222-8222-222222222222';

const entry = (detailRefs: Record<string, string | number>): LifecycleEntry => ({
  id: '33333333-3333-4333-8333-333333333333',
  workspaceId: '44444444-4444-4444-8444-444444444444',
  aggregateType: 'Category',
  aggregateId: '55555555-5555-4555-8555-555555555555',
  sequence: 2,
  kind: 'TRANSITION',
  transition: 'MERGE',
  fromState: 'ACTIVE',
  toState: 'ARCHIVED',
  machineVersion: 2,
  revisionFrom: null,
  revisionTo: null,
  aggregateVersion: 3,
  occurredAt: Instant.parse('2026-11-29T12:00:00Z'),
  actor: AuditActor.user(U),
  origin: 'ui',
  reason: null,
  correlationId: OP,
  auditLogId: null,
  eventIds: [],
  eventTypes: [],
  journalEntries: { reversed: null, reversal: null, posted: null },
  detailRefs,
  changedFields: [],
  derived: false,
});

const invalid = (refs: Record<string, string | number>) =>
  expect(() => lifecycleEntry(entry(refs))).toThrowError(
    expect.objectContaining({ code: 'AUDIT_INVALID_RECORD' }),
  );

describe('detailRefs.label (D530)', () => {
  it('[TC-AUDIT-LIFECYCLE-030] acepta label con el nombre de la otra parte y lo recorta', () => {
    const e = lifecycleEntry(entry({ mergedInto: U, operationId: OP, label: '  Supermercado  ' }));
    expect(e.detailRefs['label']).toBe('Supermercado');
    expect(lifecycleEntry(entry({ label: 'a'.repeat(120) })).detailRefs['label']).toHaveLength(120);
  });

  it('[TC-AUDIT-LIFECYCLE-032] rechaza label vacío, de más de 120 caracteres, con control o numérico', () => {
    invalid({ label: '' });
    invalid({ label: '   ' });
    invalid({ label: 'a'.repeat(121) });
    invalid({ label: 'a\nb' });
    invalid({ label: 7 });
  });

  it('[TC-AUDIT-LIFECYCLE-032] sigue exigiendo UUID o entero en cualquier otra clave', () => {
    invalid({ mergedInto: 'Supermercado' });
    invalid({ other: 'texto libre' });
    expect(lifecycleEntry(entry({ reassigned: 3 })).detailRefs['reassigned']).toBe(3);
  });
});
