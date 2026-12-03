# Diseño

## Contexto

Cuarto change de Phase 8. El change 64 conserva, por cada uno de los últimos 24 periodos terminados, la última corrida completada antes de que el periodo empezara (decisión 16), y el 65 guarda el backtesting de cada serie. El reporte 16 «Pronóstico vs real» está planificado en el catálogo de `reporting/financial-reports` (changes 58 y 59; docs/14 §7). docs/15 §10 propone un job mensual posterior al cierre y una tabla `forecasting.forecast_accuracy`; docs/14 §3 proponía una proyección `reporting.forecast_vs_actual` alimentada por `forecasting.ForecastGenerated`, que sumaría un consumidor (D249).

## Objetivos / No objetivos

**Objetivos**
- Evaluación reproducible de cada punto publicado contra el real, con la misma regla de la historia.
- Indicadores por serie y horizonte, visibles en `/pronosticos` y en el reporte 16.
- Reporte 16 disponible en el catálogo, con CSV y detalle.

**No objetivos**
- Notificar la pérdida de precisión, recalibrar intervalos, cambiar la selección de modelos por la evaluación (la selección sigue siendo por backtesting en cada corrida).

## Decisiones

1. **Dónde vive la evaluación.** En FORECAST (`forecasting.forecast_evaluation`), no en un read model de REPORTING: el real se calcula con `PeriodSeriesBuilder` y las reglas de historia de los changes 64–66 (gasto total y por categoría en la moneda de reporte, ingreso total, gasto variable líquido por moneda), y REPORTING solo lee `ForecastAccuracyQuery`. Sin consumidor de `forecast.ForecastGenerated.v1` (D249). *Alternativa descartada:* proyección en REPORTING (docs/14 §3): duplicaría las reglas del real y sumaría un consumidor.

2. **Qué se evalúa.** Para el periodo P: cada punto de P de las corridas conservadas que lo pronosticaron (P a 1, 2, 3… periodos hacia adelante), solo de series publicadas. Se compara el **valor total** (conocidos + variable) con el real total del periodo; el real del gasto variable líquido usa su propia regla.
   - **Corrida conservada, as-built.** La retención del change 64 (D420; `ScheduleForecastRuns.purge`) conserva, por periodo, la última corrida `COMPLETED` o `SUPERSEDED` cuya fecha local de fin es **igual o anterior** al primer día del periodo. Como el primer periodo pronosticado es el en curso (D424), la corrida del día 1 de P pronostica P a 1 periodo hacia adelante. `monthsAhead` se toma siempre del punto (`forecast_point.months_ahead`), no se deduce de la fecha de la corrida.
   - **Dos corridas para el mismo punto.** Si dos corridas conservadas pronosticaron P al mismo `monthsAhead` (por ejemplo, la del día 1 de P falló y la conservada para P es del mes anterior, igual que la conservada para P − 1), se evalúa la completada más tarde: la clave única de `forecast_evaluation` admite una sola fila por periodo, serie y `monthsAhead`.
   - **Corridas sin datos suficientes o fallidas (D534–D536, `fix-forecast-run-insufficient-data`, #336).** No guardan series ni puntos (D536) y la retención no las conserva para evaluar, así que no aportan filas: el periodo se evalúa con la corrida completada anterior, a más periodos hacia adelante, o queda sin evaluación a ese `monthsAhead`. Las series del gasto variable líquido de una corrida completada se evalúan como las demás publicadas, aunque no cuenten para el resultado de la corrida (D534).

3. **Cuándo (pregunta 31, D440).** Dentro de `forecasting.schedule` (diario), después de crear las corridas y de purgar, y solo con `FORECASTING_ENABLED` (el trabajo ya vuelve antes sin la función; la pasada de gastos atípicos sigue su propio interruptor): primera evaluación de P cuando `hoy ≥ fin(P) + FORECASTING_ACCURACY_GRACE_DAYS + 1` (por omisión 5); reevaluación de los 3 últimos periodos terminados que ya pasaron la gracia si el real cambió (se compara el real recalculado con el guardado; `evaluated_at` se actualiza solo si cambia). Lecturas por conjunto en la transacción de lectura del trabajo, sin consultas en paralelo sobre el mismo cliente. **Periodo sin registros:** un periodo sin ninguna transacción en el workspace (hueco, según «Huecos en la historia» del change 64) no se evalúa, porque su real 0 sería casi siempre un import pendiente y no un gasto nulo; si recibe transacciones mientras está entre esos 3 periodos, se evalúa por primera vez en el trabajo siguiente (supuesto 1). No se guarda ninguna fila ni motivo para el periodo omitido.

4. **Indicadores (D441 para la pérdida de precisión).** `AccuracyAggregator` (puro, TDD) sobre los últimos 12 periodos evaluados por serie y `monthsAhead`: MAE (escala de la moneda, HALF_EVEN), cobertura del 80 % (porcentaje con 2 decimales), sesgo = media de (esperado − real) (positivo = sobreestima), MASE = MAE / MAE del ingenuo de un periodo sobre la misma ventana de reales (`null` si el ingenuo tiene MAE 0), y `periods`. Pérdida de precisión: MASE a 1 periodo > 1.2 en cada uno de los 3 últimos periodos evaluados (con < 3 periodos, nunca); se calcula por periodo con el error absoluto del periodo sobre el MAE del ingenuo de la ventana (pregunta 32).

5. **Métricas visibles (pregunta 30, D439).** La vista y el reporte muestran MAE en la moneda («me equivoco en promedio Bs 192,00») y la cobertura del 80 %; MASE y sesgo en el detalle. Métricas OTel `pf.ml.forecast.mase` y `pf.ml.forecast.coverage80` (gauges por `scope_type`, agregadas sin ids).

6. **Reporte 16.** `GET W/reports/forecast-vs-actual` (REPORTING, `x-openspec-capability: [reporting/financial-reports]`): parámetros `scope` (por omisión `TOTAL_EXPENSE`), `scopeRef`, `monthsAhead` (1–12, por omisión 1), `from`/`to` (etiquetas de periodo; por omisión los últimos 12 evaluados), `format=csv` (CSV UTF-8 con BOM, coma y punto decimal, D366; tope de filas como los demás). Respuesta con filas por periodo, indicadores, `meta.model` por fila y `status` (`AVAILABLE`, `NO_EVALUATIONS` con `firstEvaluation {period, from}`, `DISABLED`). `firstEvaluation.period` es el periodo que la primera corrida completada conservada pronostica a `monthsAhead` periodos, y `from = fin(period) + FORECASTING_ACCURACY_GRACE_DAYS + 1`; sin ninguna corrida completada (todas sin datos suficientes o fallidas, D534) el estado es `NO_EVALUATIONS` con `firstEvaluation: null` y el texto «todavía no hay un pronóstico que evaluar». Gráfico SVG propio (D368): línea del real, línea del esperado y banda. Drill-down: enlace al reporte de gastos por categoría del periodo; para una serie de categoría, a sus movimientos (FR-REPORTING-010). Exportación auditada como las demás (D365).

7. **Catálogo.** Los dos requirements del catálogo están en la spec principal `openspec/specs/reporting/financial-reports/spec.md` (changes 58 y 59 archivados el 2026-11-21 y el 2026-11-09) y este change los modifica copiando cada requirement completo:
   - «Reportes ampliados en el catálogo» (change 59): 16 de 16 disponibles; con la función deshabilitada el reporte sigue listado y se explica al abrirlo.
   - «Catálogo de reportes con su disponibilidad» (change 58): el texto normativo no cambia (los estados `PARTIAL` y `PLANNED` siguen en el contrato) y el escenario «Catálogo al terminar este change» pasa a decir que el reporte 16 está disponible y que ninguno queda planificado.
   - Los MODIFIED conservan los nombres de escenario «Catálogo completo de Phase 7» y «Catálogo al terminar este change» para que TC-REPORTING-REPORTS-048 y TC-REPORTING-REPORTS-001 (automatizados, `confirmed`) sigan enlazados antes y después del archivo; el implementador actualiza sus resultados esperados (16 disponibles, ítem 16 `AVAILABLE` con `endpoint` y `viewPath`, `plannedIn: null`) en la tarea 3.3. TC-REPORTING-ACCURACY-005 cubre el mismo escenario desde este change.

8. **Retención.** Las evaluaciones viven 24 meses (como las corridas conservadas) y se purgan en `forecasting.schedule`; si una corrida conservada se purga, sus evaluaciones se conservan (no tienen FK con borrado en cascada a la corrida, guardan modelo y versión).

## Contratos

Cambios requeridos (aditivos; oasdiff limpio, Spectral y Redocly sin errores).

**`contracts/openapi/finance-api.v1.yaml`:**
- `GET /workspaces/{workspaceId}/reports/forecast-vs-actual` — `getForecastVsActualReport`, VIEWER; `200` `ForecastVsActualReport {status: AVAILABLE|NO_EVALUATIONS|DISABLED, firstEvaluation {period, from: LocalDate}|null, scope, scopeRef|null, currency, monthsAhead, rows[{period, actual: Money, prediction: Money, interval80 {lower, upper}, error: Money, absError: Money, inInterval80, inInterval95, model {name, version}, forecastRunId, evaluatedAt}], indicators {mae: Money|null, coverage80|null, bias: Money|null, mase|null, periods}, meta {generatedAt}}` o `text/csv`; `400 INVALID_FILTER`, `413 REPORT_EXPORT_TOO_LARGE`.
- `GET /workspaces/{workspaceId}/forecasts/accuracy` — `getForecastAccuracy`, VIEWER, `x-openspec-capability: [forecast/expense-forecasting]`; `200` `{series[{scope, scopeRef|null, currency, byMonthsAhead[{monthsAhead, mae, coverage80, bias, mase, periods}], degraded}]}`.
- `ForecastSeries.accuracy` (nullable): `{mae, coverage80, bias, mase, periods, degraded}` a 1 periodo.
- Catálogo: el ítem 16 pasa a `AVAILABLE` (valor existente del enum de estado), con `endpoint` (`/api/v1/workspaces/{workspaceId}/reports/forecast-vs-actual`), `viewPath` (`/reportes/pronostico-vs-real`) y `plannedIn: null`.
- `getForecastAccuracy` es una ruta literal junto a `/forecasts/{runId}`, como `/forecasts/latest`: se registra antes de la ruta con parámetro. `scope` usa `ForecastScope` (incluye `LIQUID_VARIABLE_OUTFLOW`); un valor desconocido o `monthsAhead` fuera de 1–12 ⇒ `400 INVALID_FILTER`.

**Contratos entre módulos:** `@pf/forecasting/contracts` `ForecastAccuracyQuery.listEvaluations({workspaceId, scope, scopeRef?, monthsAhead, from?, to?})` y `.indicators(…)`; REPORTING ya depende de FORECAST por el change 66.

## Dependencias con otros changes

| # | Necesidad | Estado | Qué hace este change |
|---|---|---|---|
| S1 | Changes 64, 65 y 66 | Fusionados, sin archivar (2026-12-03) | Requisitos fusionados; se archiva después de ellos |
| S2 | `fix-forecast-run-insufficient-data` (#336, D534–D537) | Fusionado, sin archivar | Las corridas sin datos suficientes no aportan evaluaciones (decisión 2); el reporte sin corridas completadas (decisión 6); se archiva después de él |
| S3 | `add-financial-reports` (58) | Archivado el 2026-11-21 | MODIFIED de «Catálogo de reportes con su disponibilidad» (decisión 7) |
| S4 | `add-financial-reports-extended` (59) | Archivado el 2026-11-09 | MODIFIED de «Reportes ampliados en el catálogo» |

## Riesgos / Trade-offs

- [Pocos periodos evaluados] → `periods` visible, sin pérdida de precisión con < 3, texto que lo aclara.
- [Real que cambia con imports tardíos] → reevaluación de los 3 últimos; más atrás queda fijo (declarado).
- [Confianza indebida por buen historial (RISK-015)] → la cobertura y el MAE acompañan siempre al rango.
- [Costo del trabajo diario] → pocos periodos por workspace; lecturas por conjunto; medido con el benchmark del change 64.

## Plan de migración

Una migración expand `apps/api/db/migrations/YYYYMMDDHHMMSS_forecasting_evaluation.sql`, con timestamp posterior a la última de `main` al implementar (el 2026-12-03 es `20261127120200_txn_conversion_provider_merge_grant.sql`; las de forecasting vigentes son `20261112100000_forecasting_schema`, `20261113100000_forecasting_components`, `20261114100000_forecasting_liquid_outflow_scope` y `20261126100200_forecasting_spending_anomaly`):

- `forecasting.forecast_evaluation (id uuid PK, workspace_id uuid NOT NULL → iam.workspace, period text NOT NULL, scope text NOT NULL (mismo CHECK que `forecast_series.scope`, con `LIQUID_VARIABLE_OUTFLOW`), scope_ref uuid NULL, currency varchar(16) NOT NULL, months_ahead smallint NOT NULL CHECK (months_ahead BETWEEN 1 AND 12), forecast_run_id uuid NOT NULL (sin FK, ver decisión 8), model_name text NOT NULL, model_version text NOT NULL, prediction numeric NOT NULL, lower_80 numeric NOT NULL, upper_80 numeric NOT NULL, lower_95 numeric NOT NULL, upper_95 numeric NOT NULL, actual numeric NOT NULL, naive_value numeric NULL, evaluated_at timestamptz NOT NULL, first_evaluated_at timestamptz NOT NULL)`; `UNIQUE (workspace_id, period, scope, scope_ref, currency, months_ahead)` con `NULLS NOT DISTINCT`; índice `(workspace_id, scope, scope_ref, months_ahead, period DESC)`.
- RLS forzada fail-closed, grants (`pf_worker` SELECT/INSERT/UPDATE, `pf_app` SELECT, `pf_maintenance` DELETE), registro en `platform.workspace_scoped_table`, matriz TC-SECURITY-RLS-007.

Configuración nueva: `FORECASTING_ACCURACY_GRACE_DAYS` (worker; `5`), `FORECASTING_ACCURACY_WINDOW` (api; `12`), `FORECASTING_DEGRADED_MASE` (api; `1.2`).

## Preguntas abiertas

Ninguna. Las preguntas 30, 31 y 32 de [docs/65](../../../docs/65-phase-8-consolidation-questions.md) están decididas en [docs/66](../../../docs/66-phase-8-consolidation-decisions.md) con la opción (a): **D439** (MAE en la moneda y cobertura del 80 % en la vista; MASE y sesgo en el detalle; decisión 5), **D440** (gracia de 5 días y reevaluación de los 3 últimos periodos si el real cambia; decisión 3) y **D441** (indicador de pérdida de precisión con MASE > 1.2 tres periodos seguidos, sin notificación; decisión 4).

**Supuestos (no bloquean; se siguió la opción más conservadora y coherente con D440 y D534):**

1. Un periodo sin ninguna transacción en el workspace no se evalúa hasta que recibe transacciones dentro de la ventana de 3 periodos (decisión 3, TC-FORECAST-ACCURACY-010). Alternativa descartada: evaluarlo con real 0, que con imports tardíos inflaría el MAE y podría marcar pérdida de precisión sin motivo.
2. La ventana de reevaluación son los 3 últimos periodos **terminados que pasaron la gracia**, no los 3 últimos **evaluados**: con periodos omitidos por el supuesto 1, contar solo los evaluados alargaría la ventana sin límite. Para un workspace sin huecos es lo mismo.
3. La corrida evaluada para cada periodo es la que conserva la retención as-built del change 64 (fin igual o anterior al primer día del periodo); si dos corridas conservadas pronosticaron el mismo punto, la completada más tarde (decisión 2, TC-FORECAST-ACCURACY-009).
4. **(Implementación, 2026-12-03)** Las tres variables nuevas (`FORECASTING_ACCURACY_GRACE_DAYS`, `FORECASTING_ACCURACY_WINDOW`, `FORECASTING_DEGRADED_MASE`) se leen en la API y en el worker: la API usa la gracia para informar desde cuándo se evaluará el primer periodo y la ventana y el umbral para los indicadores; el worker, la gracia para evaluar y la ventana para las métricas. Son tres variables con valor por omisión, sin conexiones ni consumidores nuevos.
5. **(Implementación)** La serie del gasto variable líquido es una por moneda: `ForecastAccuracyQuery.listEvaluations` acepta un `currency` opcional (por omisión la moneda de reporte, o la primera con evaluaciones) y el reporte 16 lo expone como parámetro opcional `currency` (aditivo).
6. **(Implementación)** El MASE se calcula con los periodos de la ventana que tienen valor ingenuo (el real del periodo anterior; el primer periodo con datos no lo tiene), tanto para el numerador como para el denominador; la pérdida de precisión divide el error absoluto de cada uno de los 3 últimos periodos por el MAE del ingenuo de la ventana. La evaluación guarda el esperado y los intervalos de la corrida; el error y la inclusión en los intervalos se derivan al leer.
7. **(Implementación)** `firstEvaluation` toma el periodo `Q + monthsAhead − 1`, con `Q` el periodo financiero en que terminó la primera corrida completada conservada, y un periodo más si la corrida terminó después del primer día de ese periodo (una corrida terminada a mitad del periodo no sirve para evaluarlo: se evalúan solo corridas hasta el día en que el periodo empezó). La evaluación solo usa las corridas que la retención conserva y la vigente; las reemplazadas aún no purgadas no cuentan, para que el resultado no dependa del momento de la purga.

## Cambios a docs compartidos

Los aplica el implementador (tarea 8.1):

- **docs/14:** §3 sin la proyección `reporting.forecast_vs_actual` (la evaluación vive en FORECAST); §7 reporte 16 disponible y as-built.
- **docs/15 §10:** monitoreo as-built (evaluación diaria con gracia, indicadores, pérdida de precisión sin alerta).
- **docs/01:** nota as-built en FR-FORECAST-009 y FR-REPORTING-008.
- **docs/08 §5.17:** `forecasting.forecast_evaluation`.
- **docs/10:** endpoints nuevos.
- **docs/18:** métricas `pf.ml.forecast.mase` y `pf.ml.forecast.coverage80`.
- **docs/28:** reporte 16 e indicador en `/pronosticos`.
- **docs/25:** US-244 implementada.
- **docs/17 y docs/38:** matriz y estado.
