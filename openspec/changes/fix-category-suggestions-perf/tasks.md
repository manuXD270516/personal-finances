# Tareas: fix-category-suggestions-perf

## 1. Diagnóstico

- [x] 1.1 Medir las fases del import con sugerencias y la sentencia de evidencia con `EXPLAIN (ANALYZE, BUFFERS)` — 2026-12-02: construcción del índice 3 049 ms en el import con historial (3 ms sin él), recorrido de las 5 000 filas 20 ms; sentencia de evidencia 4 560 ms en el workspace nuevo (plan cuadrático, 25 000 000 filas descartadas) y 17,9 ms en el principal. Detalle en design.

## 2. Arreglo (TDD)

- [x] 2.1 TC-CLASSIFICATION-AUTO-027 (equivalencia: una transacción con varios splits no cuenta como historial) en `apps/api/test/api/category-suggestions.api.test.ts` — 2026-12-02: verde con la sentencia nueva; la semántica es la misma que la anterior.
- [x] 2.2 `listEvidence` con unión `LATERAL` correlacionada por `(workspace_id, transaction_id)` en lugar de la unión plana y el `NOT EXISTS` — 2026-12-02. Medición local (escala 0,1, mismo equipo y suite sin cambios, umbrales intactos): vista previa del extracto de 5 000 filas con historial 11 698 y 12 913 ms antes, 4 474 ms después; consulta del alta sin caché p95 78 y 102 ms antes, 64 ms después; con caché p95 7 y 18 ms antes, 13 ms después. Rendimiento medido solo en esta máquina; precisión TC-CLASSIFICATION-AUTO-019 sin cambios (0.9891).

## 3. Verificación

- [x] 3.1 Gates — 2026-12-02: `format:check`, `arch:check`, `traceability:check` (0 errores), `spec:validate`, `config:docs:check`, `turbo typecheck lint test build` (solo fallan 2 tests de `@pf/traceability` por EPERM con symlinks en Windows, ajenos) y `test:integration` dos veces seguidas en verde (105 archivos, 1 035 tests). Sin contratos tocados (`contract:breaking` no aplica).
- [ ] 3.2 Nightlies programados tras la fusión (TC-CLASSIFICATION-AUTO-026): la fila de la consulta sin caché ≤ 400 ms y la del import ≤ 30 s en verde; no se pudo reproducir a escala 1 en local (el sembrado supera el `beforeAll` de 900 s de la suite). Si la consulta sin caché sigue sobre 400 ms en el workspace principal a escala 1, el siguiente paso es acortar `hydrate` para la evidencia (no carga etiquetas ni campos personalizados), que exige tocar el contrato compartido con las sugerencias de reglas — decisión del arquitecto.

## 4. Corrección de la regresión de #332 (`fix/rule-suggestions-perf`, 2026-12-03)

El nightly manual 47002039377 (Large Seed, EPYC) midió la fila «rule suggestions 5000 × 200» en 1 334 ms de mediana contra 217 ms antes de #332 (umbral 3 000 ms): la unión `LATERAL` arreglaba el workspace sin estadísticas pero empeoraba el caso normal unas 6 veces.

- [x] 4.1 TC-CLASSIFICATION-AUTO-028 (`pg-rule-evidence-stale-stats.int.test.ts`): `EXPLAIN ANALYZE` en un workspace nuevo sin estadísticas (sin Nested Loop con la guarda) y en uno con estadísticas frescas (plan comparable al de por omisión) — 2026-12-03.
- [x] 4.2 `listEvidence` vuelve a la unión plana con `NOT EXISTS` y se ejecuta con `withHashJoins`, que pasa a `infrastructure/with-hash-joins.ts` (se reexporta desde `pg-nominal-flows.ts`: los imports de #333 no cambian) — 2026-12-03. Medición local (5 000 + 5 000 gastos, mediana de 5): workspace nuevo plana sin guarda 4 809 ms, plana con guarda 15,4 ms, `LATERAL` 19,2 ms; analizado plana sin guarda 23,2 ms, con guarda 14,8 ms, `LATERAL` 13,7 ms. Con 5 000 filas los tres arreglos empatan; la diferencia de #332 solo aparece en el workspace principal del Large Seed, que no cabe en esta máquina.
- [ ] 4.3 Nightly sobre la rama: la fila «rule suggestions 5000 × 200» vuelve a ~200 ms y las de category-suggestions y budget-risk no empeoran (resultado en la descripción del PR).

