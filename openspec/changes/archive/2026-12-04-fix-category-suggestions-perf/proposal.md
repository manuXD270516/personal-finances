# Propuesta: fix-category-suggestions-perf

## Why

Las filas bloqueantes de `apps/api/test/perf/category-suggestions.perf.ts` (TC-CLASSIFICATION-AUTO-026, NFR-PERF-007) que agregó `add-category-suggestions` (D477) **nunca pasaron** en un nightly programado desde el 2026-11-26:

| Fila | Umbral | Nightly (2026-11-26 a 2026-12-02) |
|---|---|---|
| Consulta del alta manual sin caché (p95) | 400 ms | 586 a 591 ms |
| Import de 5 000 filas con 5 000 de historial hasta la vista previa | 30 s | 173 a 293 s (o `until: timeout`) |

La fila de precisión (TC-CLASSIFICATION-AUTO-019) y la del import sin historial pasan, así que el costo extra viene de leer la evidencia de las sugerencias. El diagnóstico (design) lo ubica en una consulta SQL con un plan cuadrático para workspaces recién cargados.

## What Changes

- `PgClassificationSubjects.listEvidence` (TRANSACTIONS, infraestructura): el conteo de splits vigentes pasa a una unión `LATERAL` correlacionada por `(workspace_id, transaction_id)` en lugar de la unión plana más `NOT EXISTS`. Misma evidencia, mismo orden y mismo tope; el planificador ya no puede cruzar todos los splits del workspace por cada transacción.
- Test de equivalencia (TC-CLASSIFICATION-AUTO-027): una transacción con varios splits vigentes no cuenta como historial.
- Sin cambios de comportamiento, umbrales (150 ms, 400 ms y 30 s), contratos, tablas, eventos ni configuración. Sin migraciones ni índices (`transaction_split_tx_idx` ya existe).
- Spec: 1 requirement ADDED en `classification/auto-classification`.

**Fuera de alcance:** cambiar umbrales o la lógica de los tests de perf; reducir el armado de la evidencia (etiquetas y campos personalizados que el sugeridor no usa); la caché del índice.

## Capabilities

### Modified Capabilities

- `classification/auto-classification`: la lectura de la evidencia tiene un costo lineal en la evidencia aun en un workspace sin estadísticas (1 requirement ADDED, Should, 1 scenario).

## Impact

**Componentes:** TRANSACTIONS infraestructura (`packages/contexts/transactions/src/infrastructure/pg-rule-queries.ts`). También la usa `RuleProposalsService` (sugerencias de reglas), que se beneficia igual.
**APIs, tablas, eventos, configuración:** ninguno.
