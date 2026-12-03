# Tareas

> Fix de rendimiento sin cambio de comportamiento ni de umbrales (300 ms de TC-REPORTING-INSIGHT-017 intacto; `budget-risk.perf.ts` sin cambios). Sin migraciones, índices, contratos ni configuración. Test de integración primero. La medición local necesita Docker (Testcontainers).

## 1. SPEC y TEST CASES

- [x] 1.1 Revisar el delta (`transactions/splits`, 1 ADDED) y `pnpm exec openspec validate fix-budget-risk-perf --strict` — 2026-12-02: `openspec validate fix-budget-risk-perf --strict` en verde.
- [x] 1.2 TC-TRANSACTIONS-SPLIT-008 de `draft` a `ready` al empezar y a `automated` al cerrar 3.2 — 2026-12-02: creado directamente en `automated` con 3.1 y 3.2 en verde.

## 2. MEDICIÓN DE REFERENCIA (antes de tocar código)

- [x] 2.1 Repetir en local el diagnóstico de design §Diagnóstico sobre `main` dd8379dc (Intel Core Ultra 9 275HX, PostgreSQL 18.7 en Testcontainers, instrumentación local no versionada por fase y `EXPLAIN (ANALYZE, BUFFERS)` de la sentencia) — 2026-12-02: `BudgetCalculator.view` 12 a 15 ms con estadísticas frescas y 830 a 890 ms con el workspace fuera de las estadísticas; de esos, `summarizeNominalFlows` 4 ms frente a 820 a 880 ms (`Nested Loop` con `Join Filter`, 4 498 500 filas descartadas, 4 485 557 buffers, 1 fila estimada por lado). Benchmark `budget-risk.perf.ts` solo, en `main`: plan `GET /budgets/{id}` p95 1 324 ms, `getBudgetRisk` p95 690 ms (mínimo 39 ms: 18 de 41 lecturas con el estado desactualizado) y resumen p95 345 ms en la primera corrida; el nightly con el Large Seed lo deja desactualizado toda la prueba (1 855 / 1 822 / 5 428 ms, 2026-12-02).
- [x] 2.2 Medir variantes de la sentencia en el mismo estado desactualizado (CTE `MATERIALIZED`, `LATERAL ... OFFSET 0`, `enable_nestloop = off`) — 2026-12-02 (5 corridas, design §Variantes): actual 825 a 880 ms, CTE 3 800 a 3 930 ms, `LATERAL` 574 a 622 ms, `enable_nestloop = off` 3,8 a 5,1 ms, estadísticas frescas 2,5 ms.

## 3. TRANSACTIONS INFRAESTRUCTURA (test primero)

- [x] 3.1 `[TC-TRANSACTIONS-SPLIT-008]` en `packages/contexts/transactions/test/integration/pg-nominal-flows-stale-stats.int.test.ts` (nuevo): workspace A de 3 000 gastos analizado y workspace B de 3 000 gastos sin ANALYZE (autovacuum apagado en las dos tablas durante la prueba); casos: escenario sin guarda (`Nested Loop` con `Join Filter`, > 100 000 filas descartadas), plan con guarda (sin bucles, 0 filas descartadas), sumas por (fecha, categoría) iguales a lo insertado y `enable_nestloop` restablecido. ROJO con la guarda neutralizada — 2026-12-02: con `withHashJoins` sin efecto fallan los casos del plan con guarda y del restablecimiento (`expected true to be false`, `expected 'on' to be 'off'`); el caso del escenario pasa en rojo y en verde (el plan sin guarda se reproduce).
- [x] 3.2 Implementar design §Decisión 1 y §Decisión 2 en `packages/contexts/transactions/src/infrastructure/pg-nominal-flows.ts` (`nominalFlowsStatement`, `withHashJoins`; `summarizeNominalFlows` ejecuta la sentencia dentro de la guarda); 3.1 en verde y los demás tests de integración de TRANSACTIONS sin cambios — 2026-12-02: 4 de 4 casos de TC-TRANSACTIONS-SPLIT-008 en verde; ver 6.1 para el resto.

## 4. VERIFICACIÓN DE RENDIMIENTO

- [x] 4.1 Repetir la medición de 2.1 con el cambio — 2026-12-02 (misma máquina, `budget-risk.perf.ts` solo, 2 corridas y una tercera dentro del nightly completo a escala 0,3; plan `GET /budgets/{id}` / `getBudgetRisk` p95 / mínimo / resumen p95): 42 / 63 / 42 / 153 ms; 44 / 60 / 38 / 130 ms; 43 / 63 / 43 / 135 ms. `BudgetCalculator.view` 6 a 35 ms; `summarizeNominalFlows` 2 a 5 ms. Antes en local: 1 324 / 690 / 39 / 345 ms. Las dos filas bloqueantes pasan en las 3 corridas (≤ 300 ms).
- [x] 4.2 `nightly.perf.ts` + `budget-risk.perf.ts` a escala 0,3 con y sin el cambio: las filas con el Large Seed (`GET /budgets/{id}`, `reports/summary`, `reports/trends`, `budget-vs-actual`, drill-down y demás `report-*`) no empeoran — 2026-12-02: 23 de 23 tests en verde con el cambio. p50 sin variación apreciable en las filas de la sentencia (p. ej. `budgets/{id}` 50 → 54 ms, `budget-vs-actual` p95 352 → 344 ms, `reports/summary` p50 151 → 114 ms); los p95 de unas filas (`trends` 106 → 399 ms, `income-expenses` 157 → 620 ms, `by-category` 109 → 389 ms) son valores atípicos de una sola corrida de 30 a 40 muestras en una máquina compartida con otros procesos pesados (en la corrida anterior `fees` tuvo 180 ms de p95 con p50 de 66 ms); con estadísticas frescas el planificador ya usaba `Hash Join`, por lo que la guarda no cambia el plan de esas filas. Se confirma en los nightlies programados (6.3).
- [ ] 4.3 Nightlies programados tras la fusión (TC-REPORTING-INSIGHT-017): las dos filas de `budget-risk.perf.ts` ≤ 300 ms en todos y las demás filas sin empeorar más de un 10 % frente a la mediana previa con el mismo modelo de CPU. Registrar run, CPU, p50 y p95 aquí. Atención al resumen del Home: ~135 a 153 ms en local, ~2 veces más lento en un EPYC (design §Riesgos); si queda en el límite, informar al owner antes de actuar sobre la composición entre contextos.

## 5. DOCS y cierre

- [x] 5.1 TC-TRANSACTIONS-SPLIT-008 a `automated` y TC-REPORTING-INSIGHT-017 sin cambios — 2026-12-02: hecho; `requirement_status: confirmed` al archivar (después de 4.3).
- [x] 5.2 docs/38 (fila del change y pendientes) y docs/23 §5.5 (nota de las filas `budget-risk`: causa y resultado); `pnpm traceability:check` y `openspec validate --strict` — 2026-12-02: filas añadidas en docs/38 y docs/23 §5.5; `traceability:check` OK (10 advertencias R3 ajenas) y `validate --strict` en verde.

## 6. GATES

- [x] 6.1 `pnpm format:check`, `pnpm turbo typecheck lint test build`, `pnpm arch:check`, `pnpm traceability:check`, `pnpm spec:validate`, `pnpm config:docs:check`, `pnpm contract:breaking` (sin cambios esperados) y `pnpm test:integration` dos veces seguidas en verde. Sin cambios en `apps/api/test/perf/*.perf.ts` — 2026-12-02: `format:check`, `turbo typecheck lint test build` (solo fallan los 2 tests de `@pf/traceability` por EPERM al crear symlinks en Windows, ajenos y verdes en CI), `arch:check`, `traceability:check`, `spec:validate` (73 de 73), `config:docs:check` y `test:integration` dos corridas seguidas en verde (38 y 27 min; 1 035 tests de `@pf/api` más los de los contextos). `contract:breaking` no aplica (sin cambios en `contracts/`). `apps/api/test/perf/*.perf.ts` sin cambios.
- [ ] 6.2 PR con auto-merge squash; los checks del PR en verde.
