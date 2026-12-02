# Tareas

Decisión D534 ([docs/88](../../../docs/88-forecast-insufficient-data-decision.md)). Las preguntas derivadas de docs/88 están contestadas (D535–D537, 2026-12-02, todas con la recomendación (A)). Sin Docker en la sesión, `pnpm test:integration` lo valida CI (dilo en el informe).

## 1. SPEC y TEST CASES

- [x] 1.1 Delta de `forecast/expense-forecasting` (3 ADDED) y TC-FORECAST-SERVICE-041..048 en `draft`; al empezar la implementación pasan a `ready` con `requirement_status: confirmed`. _Nota 2026-12-02: delta y TC ya fusionados en #334; los TC pasan a `automated` con `requirement_status: confirmed` (tarea 7.1)._

## 2. DOMINIO (TDD, rojo primero)

- [x] 2.1 `[TC-FORECAST-SERVICE-044]` `[TC-FORECAST-SERVICE-045]` `readiness-gate.test.ts`: `evaluateLiquid` con `truncated: true` agrega `GAP_TRUNCATED` a `readinessReasons`; con `values = []` queda `INSUFFICIENT` con `TOO_FEW_PERIODS` (faltan 3 y 6) y `GAP_TRUNCATED`; sin `truncated`, el resultado es idéntico al de hoy. Implementar el parámetro opcional `truncated` en `ReadinessGate.evaluateLiquid`. _Nota 2026-12-02: tests en rojo y luego verdes en `readiness-gate.test.ts`; `evaluateLiquid` recibe `truncated`._
- [x] 2.2 `[TC-FORECAST-SERVICE-041]` `[TC-FORECAST-SERVICE-042]` predicado puro de series principales (`isPrincipalSeries(scope)` en `readiness-gate.ts`, exportado por `domain/index.ts`): `true` para `TOTAL_EXPENSE`, `TOTAL_INCOME`, `CATEGORY_GROUP`, `CATEGORY` y `OTHER_CATEGORIES`; `false` para `LIQUID_VARIABLE_OUTFLOW`. Test que recorre `SERIES_SCOPES` para que un scope nuevo obligue a decidir. _Nota 2026-12-02: `isPrincipalSeries` en `readiness-gate.ts` (exportado vía `domain/index.ts`); el test recorre `SERIES_SCOPES`._
- [x] 2.3 `[TC-FORECAST-SERVICE-041]` `forecast-run.test.ts`: una corrida que pasó por un reintento (`failAttempt` → `RETRY`, `failureReason = SERVICE_UNAVAILABLE`) y luego `noData` queda `INSUFFICIENT_DATA` con `failureReason = null`. Implementar el `failureReason: null` en `ForecastRun.noData` (design, decisión 6). _Nota 2026-12-02: test en `forecast-run.test.ts`; `ForecastRun.noData` deja `failureReason: null`._

## 3. APLICACIÓN (TDD con los dobles de `forecasting.test.ts` y `liquid-forecast.test.ts`)

- [x] 3.1 `[TC-FORECAST-SERVICE-041]` `[TC-FORECAST-SERVICE-042]` `[TC-FORECAST-SERVICE-043]` `ExecuteForecastRun.process`: decidir el envío solo con las series principales (design, decisión 2). Tests, en rojo primero: _Nota 2026-12-02: TC-041/042/043 en `application/insufficient-data.test.ts` (rojo primero: 041, 042 terminaban `FAILED`); `process` decide con `isPrincipalSeries`. 042 usa gastos en EUR sin cotización para que los periodos estén activos sin que ninguna serie principal tenga datos, porque con los dobles las líquidas salen de los mismos periodos activos._
  - 041: transacciones de 2026-03 a 2026-08, nada en 2026-09 ni 2026-10, cuenta líquida en BOB con gasto en esos periodos, reloj 2026-11-02 y una corrida completada vigente del 2026-10-20 ⇒ resultado `INSUFFICIENT_DATA`, `w.service.requests` vacío, corrida `INSUFFICIENT_DATA`, `failureReason` nulo, `seriesPublished = 0`, `seriesInsufficient = 2`, `seriesInvalid = 0`, la vigente sigue `COMPLETED`.
  - 042: ninguna principal enviable y la líquida en BOB `SIMPLE` (4 periodos, 1152.00 BOB en 2026-10; armar el caso con los dobles, sin huecos) ⇒ `INSUFFICIENT_DATA` sin petición; la líquida no se guarda en la corrida (decisión 3) y no suma en los contadores.
  - 043 (regresión): gasto total con 8 periodos y líquida en BOB enviados; el servicio devuelve el gasto total con intervalo desordenado (900.00 BOB con 80 % de 950.00 a 1100.00) y la líquida válida ⇒ `FAILED` con `INVALID_OUTPUT`, sin reintento.
- [x] 3.2 `[TC-FORECAST-SERVICE-044]` `[TC-FORECAST-SERVICE-045]` `prepare` y `prepareLiquid`: aplicar el resultado de `applyGaps` a las series líquidas (decisión 5). Tests en `liquid-forecast.test.ts`: con nada en 2026-03 y 2026-04 la petición lleva la líquida en BOB desde 2026-05 con 6 puntos y 1152.00 en 2026-10, y la serie guardada lleva `GAP_TRUNCATED`; con nada en 2026-09 y 2026-10 la líquida queda guardada `INSUFFICIENT`, sin puntos, con `GAP_TRUNCATED`. Revisar que los tests existentes de TC-FORECAST-CASHFLOW-001..003 sigan en verde sin cambiar sus expectativas (no tienen huecos); si alguno cambia, registrar el motivo aquí. _Nota 2026-12-02: TC-044/045 en `insufficient-data.test.ts` (044 en rojo primero); `prepare` pasa `historyFrom` y `truncated` a `prepareLiquid`. Los tests de TC-FORECAST-CASHFLOW-001..003 siguen verdes sin cambios._
- [x] 3.3 `[TC-FORECAST-SERVICE-046]` `finishNoData`: operación `SUCCEEDED` al 100 % sin `error`, entrada de recorrido `no_data`, ningún mensaje en el outbox, métricas `insufficient(2)` y `observeDuration('insufficient_data', …)`, y nunca `failure('invalid_output')` (doble de métricas). _Nota 2026-12-02: TC-046 en `insufficient-data.test.ts` (operación `SUCCEEDED` sin error, recorrido `started` y `no_data`, outbox sin altas, métricas `insufficient(2)` e `insufficient_data`, sin `failure`). `storedFor` recibe `noData` y omite las líquidas enviables (D536)._

## 4. INFRAESTRUCTURA

- [x] 4.1 Sin cambios esperados (sin migraciones ni puertos nuevos). Confirmar que `PgSeriesRepository.insertAll` (`infrastructure/pg-forecasting.ts`) acepta la lista sin las líquidas enviables y que no hay CHECK que lo impida (no lo hay en `20261112100000_forecasting_schema.sql` ni en `20261114100000_forecasting_liquid_outflow_scope.sql`). Marcar con esa nota. _Nota 2026-12-02: confirmado, sin cambios de infraestructura; `insertAll` acepta la lista sin esas líquidas y ningún CHECK lo impide._

## 5. API (integración)

- [x] 5.1 `[TC-FORECAST-SERVICE-041]` `[TC-FORECAST-SERVICE-046]` `apps/api/test/api/forecasting.api.test.ts`: workspace con transacciones de 2026-03 a 2026-08 y una cuenta líquida en BOB, nada en 2026-09 ni 2026-10, reloj 2026-11-02; el worker procesa la corrida con el servicio simulado ⇒ `GET …/forecasts/{runId}` con `status = INSUFFICIENT_DATA`, `failureReason = null` y `seriesCount = {published: 0, insufficient: 2, invalid: 0}`; el servicio simulado no recibió peticiones; la operación `FORECAST` terminó `SUCCEEDED`; `GET …/forecasts/{runId}/lifecycle` muestra `RUNNING → INSUFFICIENT_DATA`; ningún `forecast.ForecastGenerated.v1` de esa corrida en el outbox. Sin cambios en OpenAPI: `pnpm contract:breaking` limpio. _Nota 2026-12-02: `apps/api/test/api/forecasting.api.test.ts` (describe «corrida sin registros…»), verde con Testcontainers; sin cambios en `contracts/` (el diff es vacío, así que `contract:breaking` no aplica)._
- [x] 5.2 `[TC-FORECAST-SERVICE-048]` misma prueba con una corrida completada previa: `GET …/forecasts/latest` devuelve `AVAILABLE` con la anterior, `stale = false` y `lastAttempt = {status: INSUFFICIENT_DATA, failureReason: null}`. _Nota 2026-12-02: mismo describe, segunda prueba (TC-048)._

## 6. UI

- [x] 6.1 `[TC-FORECAST-SERVICE-047]` `[TC-FORECAST-SERVICE-048]` `apps/web/src/ui/forecasts/forecasts.test.tsx`: `ForecastsView` con `status = NONE` y `lastAttempt.status = INSUFFICIENT_DATA` muestra `forecast-none` y `forecast-service-last` con `data-run-status="INSUFFICIENT_DATA"` y el texto «sin datos suficientes», sin `forecast-service-reason`; con `status = AVAILABLE`, `stale = false` y el mismo `lastAttempt`, sin `forecast-stale` ni `forecast-service-reason`. Sin cambios de código de la vista ni de i18n (si la prueba pide alguno, registrarlo aquí y correr el E2E de `/pronosticos` con `PF_E2E_PROJECT`). _Nota 2026-12-02: TC-047 y TC-048 en `forecasts.test.tsx`; pasan sin cambios de código de la vista ni de i18n (sin E2E)._

## 7. TESTS AUTOMATIZADOS y regresión

- [x] 7.1 TC-FORECAST-SERVICE-041..048 a `automated` con `automated_tests` y `requirement_status: confirmed`; `pnpm traceability:check` sin errores ni advertencias. _Nota 2026-12-02: TC-041..048 a `automated`; `pnpm traceability:check` sin errores._
- [ ] 7.2 Gates de `CLAUDE.md`: `pnpm format:check`, `pnpm turbo typecheck lint test build`, `pnpm arch:check`, `pnpm traceability:check`, `pnpm spec:validate`, `pnpm config:docs:check`, `pnpm contract:breaking` y `pnpm test:integration` dos veces seguidas en verde. E2E solo si cambió la UI (tarea 6.1).

## 8. DOCUMENTATION

- [x] 8.1 `docs/38-estado-y-pendientes.md` §1.5: fila del change a «Implementado» con el PR. _Nota 2026-12-02: `docs/38` §1.5 actualizado a «Implementado»._
- [ ] 8.2 Archivar después de los changes 64, 65 y 66 (design, «Plan de migración»); si el archivo crea `openspec/specs/forecast/expense-forecasting`, reemplazar el `## Purpose` «TBD».
