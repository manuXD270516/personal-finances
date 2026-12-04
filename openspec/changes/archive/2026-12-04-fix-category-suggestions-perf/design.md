# Diseño: fix-category-suggestions-perf

## Diagnóstico

Medición local (2026-12-02, Windows, Docker Testcontainers PostgreSQL 18.7, Large Seed a escala 0,1; la escala 1 no cabe en el `beforeAll` de 900 s de la suite en esta máquina), con instrumentación temporal no versionada.

1. **Las sugerencias por fila no son el costo**: `CategorySuggestionService.suggestMany` hace **una** llamada por etapa de clasificación (todas las filas) y recorre las 5 000 filas en ~20 ms (`CategorySuggestionIndex.suggest` son un par de búsquedas en `Map`). La construcción del índice de evidencia (`currentIndex`) tarda 3 ms en el import sin historial y **3 049 ms** en el import con 5 000 de historial: casi todo el `buildProposals` (3 087 ms).
2. **Dentro de esa construcción, la consulta de evidencia** (`listEvidence`). `EXPLAIN (ANALYZE, BUFFERS)` de la misma sentencia:
   - workspace principal del Large Seed (2 286 filas de evidencia, estadísticas al día): 17,9 ms, plan correcto (`Nested Loop Anti Join` sobre `transaction_split_tx_idx`).
   - workspace recién creado con 5 000 filas (sin `ANALYZE` todavía: el autovacuum no corrió): **4 560 ms**. El planificador estima 1 fila para el workspace y elige `transaction_split_category_idx` filtrando solo por `workspace_id`; el `transaction_id = t.id` queda como filtro de la unión (`Rows Removed by Join Filter: 24 995 000`) y el `NOT EXISTS` repite lo mismo (25 000 000 filas descartadas, 904 920 buffers). Costo cuadrático: 5 000 × 5 000.
3. En el nightly el import crea un workspace nuevo con 5 000 filas en la misma sesión (sin estadísticas) y las CPU de los runners son más lentas que la local: de ahí 173 a 293 s frente a 3 a 12 s locales. La consulta del alta manual (586 ms) es la misma sentencia sobre el workspace principal a escala 1 con hasta 5 000 filas de evidencia y la carga de fondo del nightly; no se reprodujo a escala 1 (ver pendientes en tasks).

En producción pasa lo mismo cada vez que se cargan muchas transacciones antes de que el autovacuum analice las tablas.

## Decisión

Reescribir la lectura de evidencia con una unión `LATERAL` correlacionada por `(workspace_id, transaction_id)` que cuenta los splits vigentes y exige que sea uno (`count(*) OVER () = 1`). El predicado correlacionado solo puede resolverse por `transaction_split_tx_idx`, sea cual sea la estimación de filas, y reemplaza al `NOT EXISTS`. La categoría se une por clave primaria. Semántica idéntica a la anterior (una sola porción vigente, sin la categoría «sin categoría», con origen manual o desconocido en transacciones manuales o importadas); orden y tope sin cambios.

Alternativas descartadas: `ANALYZE` o estadísticas extendidas por migración (el estado de las estadísticas no es nuestro: el import corre antes del autovacuum); subir `maxEvidence` o tocar umbrales (cambia el comportamiento); reducir el armado de la evidencia (`hydrate` trae etiquetas y campos personalizados que el sugeridor no usa, pero es contrato compartido con las sugerencias de reglas y no es la causa dominante).

## Medición (misma máquina, solo `category-suggestions.perf.ts`)

| | Antes | Después |
|---|---|---|
| Construcción del índice en la etapa de clasificación del import con 5 000 de historial | 3 049 ms | no medida por separado (ver la fila siguiente) |
| Vista previa del extracto de 5 000 filas con historial | 11 698 y 12 913 ms | 4 474 ms |
| Consulta del alta manual sin caché p95 | 78 y 102 ms | 64 ms |
| Consulta del alta manual con caché p95 | 7 y 18 ms | 13 ms |

Los umbrales no se tocan. La mejora en los nightlies (workspace nuevo y CPU más lentas) no se puede reproducir local: queda a confirmar con el nightly programado.

## Riesgos

- Plan distinto en workspaces con estadísticas buenas: el principal del Large Seed no empeora (consulta del alta 64 ms p95 sin caché, antes 78 a 102 ms).

## Corrección posterior: la `LATERAL` empeoraba el caso con estadísticas frescas (2026-12-03)

El nightly manual 47002039377 (Large Seed, EPYC) midió en `rules.perf.ts` la fila «rule suggestions 5000 × 200» en 1 334 ms de mediana, contra 217 ms antes de #332. La `LATERAL` con `count(*) OVER ()` obliga a una subconsulta por transacción aun cuando el planificador tiene buenas estadísticas y habría elegido una unión plana con anti-join.

Decisión: volver a la unión plana con `NOT EXISTS` y ejecutarla con `withHashJoins` (`SET LOCAL enable_nestloop = off`, igual que `summarizeNominalFlows` en `fix-budget-risk-perf`). La guarda descarta el `Nested Loop` con `Join Filter` cuadrático del workspace sin estadísticas y deja al planificador elegir hash o mezcla en el resto. El resultado es idéntico (mismo SQL; TC-CLASSIFICATION-AUTO-027 sin cambios). `withHashJoins` se movió a `infrastructure/with-hash-joins.ts` para compartirlo entre `pg-nominal-flows.ts` y `pg-rule-queries.ts`; `pg-nominal-flows.ts` lo reexporta.

Medición local con `EXPLAIN ANALYZE` y 5 000 gastos (mediana de 5 ejecuciones):

| Escenario | Plana sin guarda | Plana con guarda | `LATERAL` (#332) |
|---|---|---|---|
| Workspace nuevo sin estadísticas | 4 809 ms | 15,4 ms | 19,2 ms |
| Workspace analizado | 23,2 ms | 14,8 ms | 13,7 ms |

A esta escala los tres arreglos son equivalentes; la regresión de 1 334 ms solo se observa en el workspace principal del Large Seed (nightly). La verificación final es la fila del nightly sobre la rama (tarea 4.3).

