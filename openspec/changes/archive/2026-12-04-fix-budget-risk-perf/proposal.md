# Propuesta: fix-budget-risk-perf

## Why

Las dos filas bloqueantes de `apps/api/test/perf/budget-risk.perf.ts` (change 74 `add-budget-overrun-risk`, TC-REPORTING-INSIGHT-017, NFR-PERF-004, p95 ≤ 300 ms) **nunca pasaron** en un nightly programado y hacen fallar el job `perf (Large Seed + NFR-PERF)` desde el 2026-11-26:

| Fila | Nightly 2026-11-26 (job 140051094371) | Nightly 2026-12-02 (job 143150035113) |
|---|---|---|
| `GET /budgets/{id}` del plan de 40 líneas (informativa, mismo cálculo) | 1 891 ms | 1 855 ms |
| `getBudgetRisk` (p95; mínimo) | 1 864 ms (1 807) | 1 822 ms (1 755) |
| `getReportSummary` con el bloque de riesgo (p95) | 5 599 ms | 5 428 ms |

El resumen del Home cuesta 3 veces el cálculo del plan porque lo calculan tres bloques por petición (disponible, calendario de flujo de caja y riesgo): 3 × 1,8 s = 5,4 s. Las filas de resumen de los demás benchmarks del mismo nightly dan p95 de ~100 ms.

Diagnóstico (design §Diagnóstico): **no es el cálculo del riesgo ni un N+1**. Es una sola sentencia, la lectura agregada de porciones (`summarizeNominalFlows`, TRANSACTIONS), a la que el planificador de PostgreSQL le da un plan de unión por bucle anidado con `Join Filter` (4,5 millones de comparaciones para 3 000 gastos) porque sus estadísticas no conocen todavía al workspace creado por el benchmark. Con la guarda del cambio la misma sentencia pasa de ~820 ms a ~5 ms en la máquina de referencia.

El umbral de 300 ms no cambia, ni el comportamiento ni la lógica del benchmark.

## What Changes

- **Lectura agregada de porciones sin uniones por bucle anidado** (TRANSACTIONS, infraestructura): `summarizeNominalFlows` ejecuta su sentencia con `SET LOCAL enable_nestloop = off` y restablece el valor al terminar, de modo que la unión porciones ↔ transacciones del rango es por hash o por mezcla. Mismo SQL y mismo resultado con cualquier plan; no toca el contrato público ni la consulta.
- Sin índices ni migraciones (design §Alternativas: ningún índice cambia la elección cuando se estima 1 fila por lado).
- Sin cambios de API, eventos, tablas, configuración, umbral ni del benchmark `budget-risk.perf.ts`.
- Spec: 1 requirement ADDED en `transactions/splits` (resultado idéntico con cualquier plan y costo no cuadrático; sin cambio de comportamiento observable).

**Fuera de alcance:** subir el umbral; cambiar el benchmark (por ejemplo agregarle un `ANALYZE` tras sembrar); reducir las tres evaluaciones del plan por resumen (cada una cuesta ~12 ms con el arreglo); `listPortions` (drill-down: mismo patrón de unión pero acotado por `LIMIT`; sin medición que lo justifique); ajustar autovacuum por tabla.

## Capabilities

### New Capabilities

- Ninguna.

### Modified Capabilities

- `transactions/splits`: la lectura agregada de porciones es estable ante las estadísticas del planificador, con el mismo resultado (1 requirement ADDED, Should, 2 scenarios).

## Impact

**Specs impactadas:** `transactions/splits` (1 ADDED).

**Componentes/contextos impactados:** TRANSACTIONS infraestructura (`packages/contexts/transactions/src/infrastructure/pg-nominal-flows.ts`). Beneficia a todo consumidor de `summarizeNominalFlows` (presupuestos y su riesgo, Home, reportes, deudas); ningún puerto ni contrato público cambia.

**APIs impactadas:** ninguna; `contracts/openapi` sin cambios (oasdiff limpio).

**Tablas impactadas:** ninguna.

**Eventos impactados:** ninguno.

**Migraciones requeridas:** ninguna.

**Test cases:** AÑADIDO TC-TRANSACTIONS-SPLIT-008 (integración: plan sin bucles anidados con estadísticas desactualizadas, sumas idénticas a las insertadas y configuración restablecida). MODIFICADOS: ninguno (TC-REPORTING-INSIGHT-017 y la fila `budget-risk.perf.ts` siguen igual). DEPRECADOS: ninguno.

**Invariantes:** ninguna cambia; el conjunto de porciones sumadas es el mismo (INV-023: solo asientos activos).

**Impacto de regresión:** la sentencia es compartida por presupuestos, riesgo, Home, reportes y deudas; los tests de integración de `pg-nominal-portions`, `pg-loans`, presupuestos y reportes cubren el resultado. Las filas del nightly con el Large Seed (`report-*`, `GET /budgets/{id}`, `reports/summary`) no deben empeorar (design §Medición).

**Riesgos introducidos:** `enable_nestloop = off` es una configuración del planificador acotada a la sentencia; si una unión futura de esta consulta necesitara un bucle anidado de verdad, el planificador lo sigue pudiendo elegir con un costo penalizado, nunca falla.

**Relación con otros changes:** corrige la verificación 5.2 de `add-budget-overrun-risk` (change 74), cuya fila de rendimiento nunca había pasado en un nightly programado.
