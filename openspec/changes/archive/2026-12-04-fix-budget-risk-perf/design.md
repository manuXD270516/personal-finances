# Diseño: fix-budget-risk-perf

## Contexto

`getBudgetRisk` (`BudgetRiskCalculation.compute`, REPORTING) lee el plan del periodo con `BudgetVsActualQuery.getForPeriod` (PLANNING, `BudgetCalculator.view`), las ocurrencias pendientes y resueltas (COMMITMENTS), el árbol de categorías y, si están habilitados, los pronósticos, y delega la proyección en `BudgetOverrunProjector` (dominio puro). `BudgetCalculator.view` obtiene el gastado con **una** sentencia: `NominalFlowQuery.summarizeNominalFlows` (TRANSACTIONS, `pg-nominal-flows.ts`), que agrega las porciones vigentes del periodo por fecha, naturaleza, categoría y moneda. El resumen del Home (`getReportSummary`) calcula el plan tres veces por petición: disponible (`spendable`), calendario de flujo de caja y riesgo.

El benchmark `budget-risk.perf.ts` crea un workspace nuevo por la API, con un plan de 40 líneas, 3 000 gastos de 5.00 BOB en noviembre de 2026 y 20 compromisos pendientes, y mide 40 lecturas. En el nightly corre después de `nightly.perf.ts`, sobre la misma base que ya contiene el Large Seed (21 workspaces, ~100 000 transacciones del principal).

## Diagnóstico

### Medición en el nightly

La fila informativa `GET /budgets/{id}` del plan de 40 líneas de ese workspace da p95 1 855 ms (2026-12-02) y 1 891 ms (2026-11-26), mientras que `GET /budgets/{id}` de 30 líneas sobre un workspace del Large Seed da p95 59 ms en el mismo job. `getBudgetRisk` (1 822 ms, mínimo 1 755 ms) es el plan más ~30 ms de lecturas propias; el resumen (5 428 ms) es 3 × el plan. Todo el costo está en el cálculo del plan de un workspace recién creado, no en el riesgo.

### Medición local por fase

Máquina: Intel Core Ultra 9 275HX, `main` dd8379dc, PostgreSQL 18.7 en Testcontainers, `performance.now()` temporal (no versionado) en `BudgetCalculator.view` y en `summarizeNominalFlows`.

| Fase de `BudgetCalculator.view` (ms) | Estado fresco | Estadísticas desactualizadas |
|---|---|---|
| calendario, monedas, árbol | 6 | 6 |
| `summarizeNominalFlows` (SQL) | 4 | **820 a 880** |
| armado de flujos, tasas, líneas, cruces | 5 | 5 |
| **Total** | **12 a 15** | **830 a 890** |

El mismo benchmark, sin Large Seed y con el Large Seed a escala 0,3, pasa o falla según el momento: mientras las estadísticas de las tablas no incluyen al workspace (hasta que autovacuum analiza), 18 de las 41 lecturas del riesgo tardaron ~830 ms y el resto 12 ms. En el nightly, con las tablas ya grandes (3 000 gastos nuevos no llegan al 10 % de filas que dispara el análisis automático), el estado desactualizado dura toda la prueba.

### Plan (EXPLAIN ANALYZE, estado desactualizado)

```
GroupAggregate (cost=16.89..16.93 rows=1) (actual time=821 rows=760)
  -> Sort (rows=1) (actual rows=3000)
    -> Nested Loop (rows=1) (actual time=0.6..817 rows=3000)
         Join Filter: (s.transaction_id = t.id)
         Rows Removed by Join Filter: 4 498 500
         Buffers: shared hit=4 485 557
         -> Index Scan transaction_split_category_idx on transaction_split s (rows=1, actual rows=3000)
         -> Index Scan transaction_ws_date_idx on transaction t (rows=1, actual rows=1500.5 loops=3000)
              Index Cond: (workspace_id = ... AND transaction_date >= '2026-11-01' AND transaction_date <= '2026-11-30')
Execution Time: 821.717 ms
```

### Causa

1. El workspace no figura en `pg_statistic` de `txn.transaction` ni de `txn.transaction_split`: como los demás workspaces ya ocupan toda la lista de valores más frecuentes de `workspace_id`, PostgreSQL estima ~1 fila para el workspace nuevo (selectividad de un valor ausente cuando todos los distintos están en la lista).
2. Con 1 fila estimada por lado, el costo de un `Nested Loop` (≈ 16,9) es menor que el de un `Hash Join`; el planificador recorre, **para cada una de las 3 000 porciones**, el rango de fechas de las transacciones (1 500 filas de `transaction_ws_date_idx`) y descarta con `Join Filter` las que no son suyas: 3 000 × 1 500 = 4,5 millones de comparaciones y 4,5 millones de buffers. El costo es cuadrático en las filas del rango y corre en un solo hilo de la base, por eso escala con la CPU del runner (≈ 2,2 × entre la máquina de referencia y el AMD EPYC: 820 ms → ~1 800 ms).
3. Las demás fases del cálculo del plan suman ~10 ms (tabla anterior); no hay N+1, `await` por línea ni falta de índice (el índice único `transaction_ws_id_uk (workspace_id, id)` existe; con 1 fila estimada por lado la diferencia de costo frente al índice por fecha es de 0,02 y el planificador elige el segundo).
4. En producción pasa lo mismo, con menor probabilidad, para un workspace con una carga reciente grande que aún no analizó el autovacuum (por ejemplo, un import de miles de filas en un workspace nuevo) en una instancia con pocos workspaces.

### Variantes medidas en el mismo estado desactualizado

`EXPLAIN (ANALYZE)` dentro de la misma unidad de trabajo, 5 corridas (ms):

| Variante | Tiempo de ejecución |
|---|---|
| Sentencia actual | 825 a 880 |
| Con CTE `MATERIALIZED` de las transacciones del rango | 3 800 a 3 930 (peor: el planificador reescanea el CTE por porción) |
| `LATERAL (... OFFSET 0)` de las porciones por transacción | 574 a 622 (sigue eligiendo mal) |
| **Actual con `SET LOCAL enable_nestloop = off`** | **3,8 a 5,1** |
| Sentencia actual con estadísticas frescas | 2,5 |

## Objetivos / No objetivos

**Objetivos**

- Mismo resultado de la lectura agregada con cualquier plan (TC-TRANSACTIONS-SPLIT-008).
- Costo de la sentencia sin término cuadrático en porciones × transacciones del rango, aun con estadísticas desactualizadas.
- Filas de TC-REPORTING-INSIGHT-017 bajo 300 ms sin tocar su umbral ni su lógica.

**No objetivos**

- Cambiar el umbral de 300 ms, las muestras o la siembra de `budget-risk.perf.ts`.
- Cambiar el contrato `NominalFlowQuery`, índices, tablas o configuración.
- Evitar las tres evaluaciones del plan del resumen del Home (cada una cuesta ~12 ms con el arreglo).

## Decisiones

### Decisión 1: guarda `SET LOCAL enable_nestloop = off` alrededor de la sentencia

`withHashJoins(run)` (TRANSACTIONS, `pg-nominal-flows.ts`): `SET LOCAL enable_nestloop = off`, ejecuta la sentencia y `SET LOCAL enable_nestloop = DEFAULT`. La configuración es local a la transacción de la unidad de trabajo y se restablece al terminar la sentencia, para que las demás sentencias de la unidad (los reportes ejecutan decenas) se planifiquen como siempre. Si la sentencia falla, la transacción queda abortada y se propaga el error original (no se intenta restablecer: la sentencia de restablecimiento fallaría y lo ocultaría).

Por qué es correcto para esta sentencia: agrega **un rango completo de fechas** (todas las transacciones del rango se unen con todas sus porciones), de modo que `Hash Join` o `Merge Join` son siempre una buena elección y un bucle anidado solo gana con rangos de una o dos filas, donde el hash cuesta microsegundos. Con la guarda, PostgreSQL 18 (que cuenta los nodos desactivados) sigue pudiendo usar un bucle anidado cuando la consulta lo exige (las uniones `LATERAL` de las etiquetas y de las comisiones de transferencias), pero prefiere el plan con menos nodos de ese tipo.

Equivalencia: no cambia el SQL, solo cómo se ejecuta; el resultado de un `GROUP BY ... ORDER BY` determinista es el mismo con cualquier plan. TC-TRANSACTIONS-SPLIT-008 lo compara con una suma por construcción y los tests de integración existentes de `summarizeNominalFlows` (filtros, `groupBy`, etiquetas, comisiones) no cambian.

### Decisión 2: refactor mínimo para poder verificar el plan

La sentencia se arma en `nominalFlowsStatement(input)` (exportada, sin ejecutarla) y `PgNominalFlowQuery.summarizeNominalFlows` la ejecuta dentro de `withHashJoins`. Así el test de integración obtiene el `EXPLAIN (ANALYZE, FORMAT JSON)` de **exactamente** la sentencia de producción, sin duplicar el SQL.

### Alternativas descartadas

| Alternativa | Por qué no |
|---|---|
| Subir el umbral de 300 ms | Fuera de alcance; el costo no es del riesgo |
| `ANALYZE` tras sembrar en `budget-risk.perf.ts` | Cambia la lógica del benchmark (no se toca) y no corrige el problema de producto (cualquier carga grande reciente) |
| CTE `MATERIALIZED` o `LATERAL ... OFFSET 0` | Medidos: 3,9 s y 0,6 s con el estado desactualizado (peor o igual) |
| Más autovacuum (`autovacuum_analyze_scale_factor`) por tabla | Depende del momento en que corra el demonio (el nightly seguiría variando); el análisis llega tarde para la primera carga |
| Índice nuevo (por ejemplo cubriente por fecha) | Con 1 fila estimada por lado el planificador sigue eligiendo por una diferencia mínima de costo; no es determinista |
| Leer las transacciones del rango y luego sus porciones con `= ANY($ids)` en dos sentencias | Dos viajes, parámetros de decenas de miles de uuids en reportes de 24 meses y cambio del contrato interno |
| Evaluar el plan una sola vez por petición de resumen (hoy tres) | Cambia la composición de tres contextos para ahorrar ~25 ms con el arreglo; no es la causa |
| `enable_nestloop = off` a nivel de conexión o sesión | Afectaría a todas las demás sentencias (los accesos puntuales por id necesitan bucles anidados) |

## Contratos

Sin cambios: ni OpenAPI (oasdiff limpio, sin `ErrorCode` nuevos), ni eventos, ni puertos públicos (`@pf/transactions/contracts`). `nominalFlowsStatement` y `withHashJoins` son internos de la infraestructura (exportados para las pruebas de integración).

## Pruebas

| TC | Nivel | Qué fija |
|---|---|---|
| TC-TRANSACTIONS-SPLIT-008 | integración (PostgreSQL 18, Testcontainers) | Con un workspace analizado y otro de 3 000 gastos sin análisis (autovacuum apagado), el plan sin la guarda tiene `Nested Loop` con `Join Filter` (> 100 000 filas descartadas); con la guarda no hay bucles ni filas descartadas; las sumas por (fecha, categoría) son las insertadas; `enable_nestloop` vale `off` dentro y `on` después |
| TC-REPORTING-INSIGHT-017 | rendimiento (nightly) | Sin cambios: p95 ≤ 300 ms de `getBudgetRisk` y del resumen |

El test de plan usa el escenario real (estadísticas desactualizadas) y no el tiempo, que depende de la CPU del runner; su primer caso verifica que sin la guarda el escenario sigue reproduciéndose, para que la prueba no pase en vano si una versión futura de PostgreSQL cambia el plan.

## Riesgos / Trade-offs

- **Planes con `Nested Loop` realmente óptimo:** no existen para esta sentencia (agrega rangos de fechas); con etiquetas o comisiones el `LATERAL` sigue siendo bucle.
- **Resumen del Home en CI:** con el arreglo el cálculo del plan baja a ~12 ms (×3 por resumen; ~31 ms de bloque de riesgo p50 en local). El p95 del resumen medido en local es 130 a 153 ms; en un runner AMD ~2 veces más lento quedaría en ~260 a 300 ms frente al umbral de 300 ms. Casi todo (~100 ms) es el resumen anterior al riesgo. Si el nightly lo deja en el límite, la siguiente palanca sería calcular el plan una sola vez por petición (no incluida: cambia la composición entre contextos).
