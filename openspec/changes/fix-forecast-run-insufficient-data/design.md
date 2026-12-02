# Diseño

## Contexto

Decisión del owner D534 ([docs/88](../../../docs/88-forecast-insufficient-data-decision.md), 2026-12-02): si todas las series de gasto quedan insuficientes, la corrida de pronóstico termina `INSUFFICIENT_DATA` y la vista muestra el aviso de datos insuficientes, no un error.

Código actual (contexto `@pf/forecasting`, verificado el 2026-12-02):

- `ReadinessGate.applyGaps` (`domain/readiness-gate.ts`) corta la historia después del último tramo de 2 o más periodos con `active = false` (sin ninguna transacción del workspace). Si el tramo llega al último periodo terminado, devuelve `periods = []` y `truncated = true`; `ReadinessGate.evaluate` produce entonces solo `TOTAL_EXPENSE` y `TOTAL_INCOME`, ambas `INSUFFICIENT` con `TOO_FEW_PERIODS` y `GAP_TRUNCATED` (las categorías y grupos sin datos se omiten).
- `ExecuteForecastRun.prepareLiquid` (`application/execute-forecast-run.ts`) arma las series `LIQUID_VARIABLE_OUTFLOW` desde el primer periodo con flujos líquidos hasta el último terminado, con ceros en los periodos vacíos, y las evalúa con `ReadinessGate.evaluateLiquid` **sin la regla de huecos**. Con 4 periodos de gasto y 2 vacíos al final, queda `MODEL` o `SIMPLE`.
- `process` calcula `sendable` sobre `prepared.evaluated` (principales y líquidas). Con la líquida enviable, llama al servicio en vez de ir a `finishNoData`.
- `storedFor` cuenta `published`, `insufficient` e `invalid` solo con las series no líquidas. En `finishComplete`, `published === 0` ⇒ `run.failNow('INVALID_OUTPUT')`, operación `FAILED` con `error.code = INVALID_OUTPUT`, métrica `failure('invalid_output')`, sin reintento.
- La UI (`apps/web/src/ui/forecasts/ForecastsView.tsx`, `ServiceStatus`) ya muestra `lastAttempt.status = INSUFFICIENT_DATA` como «Última corrida: sin datos suficientes» y solo muestra el motivo si el estado es `FAILED`. `ForecastQueries.getLatest` solo marca `stale` por una corrida posterior `FAILED` o por antigüedad (35 días).

La capability `forecast/expense-forecasting` existe solo en los changes activos 64 (`add-ml-forecasting-service`, que la crea), 65 (`add-expense-forecasts`), 66 (`add-predicted-cash-flow-band`) y 67 (`add-forecast-accuracy`). Los requirements que este change precisa están en el 64 («Corrida de pronóstico con ciclo de vida», «Huecos en la historia», «Resultado validado antes de publicarse») y en el 66 («Pronóstico del gasto variable por moneda para el flujo de caja»).

## Objetivos / No objetivos

**Objetivos**

- Que una corrida sin ninguna serie principal con datos suficientes termine `INSUFFICIENT_DATA`, sin llamar al servicio, con o sin series líquidas.
- Que las series líquidas sigan la regla de huecos de las demás (ya exigida por los changes 64 y 66).
- Que `INVALID_OUTPUT` quede solo para una salida realmente inválida del servicio.
- Probar el caso de punta a punta en la aplicación, en la API (integración) y en la vista.

**No objetivos**

- Cambiar umbrales (`FORECASTING_MIN_PERIODS_*`), la regla de huecos de las series principales o el servicio Python.
- Explicar en la vista los periodos que faltan cuando no hay pronóstico vigente (pregunta 3 de docs/88).
- Pronosticar las series líquidas sin series principales (pregunta 2 de docs/88).
- Migraciones, OpenAPI, eventos o códigos de error nuevos.

## Decisiones

1. **Series principales y líquidas.** Se llama «series principales» a las que produce `ReadinessGate.evaluate` (`TOTAL_EXPENSE`, `TOTAL_INCOME`, `CATEGORY_GROUP`, `CATEGORY`, `OTHER_CATEGORIES`) y «líquidas» a las `LIQUID_VARIABLE_OUTFLOW`. Es la misma partición que ya usan los contadores de la corrida (`storedFor` excluye las líquidas). El ingreso total cuenta como principal (pregunta 1 de docs/88, recomendación A: no cambia el comportamiento actual ni el requirement del change 64). Se agrega en el dominio un predicado puro `isPrincipalSeries(scope)` (o equivalente en `readiness-gate.ts`) para no repetir la comparación con `'LIQUID_VARIABLE_OUTFLOW'` en la aplicación.

2. **Decisión de enviar.** En `ExecuteForecastRun.process`:
   - `principalSendable = prepared.evaluated.filter(s => isPrincipalSeries(s.scope) && s.readiness !== 'INSUFFICIENT')`.
   - Si `principalSendable.length === 0` ⇒ `finishNoData` y resultado `{kind: 'INSUFFICIENT_DATA'}`. **No se llama al servicio** ni se arma la petición.
   - Si no, se arma la petición como hoy (con las principales y las líquidas enviables) y sigue `finishComplete`.

   *Alternativa descartada:* llamar al servicio con las líquidas y decidir después (`finishComplete` con `published === 0` ⇒ `noData`). Gasta una llamada de hasta 300 s y deja series líquidas `PUBLISHED` en una corrida que no se vuelve vigente.

3. **Series guardadas en una corrida sin datos.** `finishNoData` guarda, como hoy, todas las series principales con `status = INSUFFICIENT`, sus `readinessReasons` y sus conocidos, y las líquidas `INSUFFICIENT`. Una líquida con `readiness` `SIMPLE` o `MODEL` **no se guarda** en esa corrida (pregunta 2 de docs/88, recomendación A): no se pronosticó, y guardarla como `INSUFFICIENT` contradiría su `readiness` o, con `storedFor` actual, la dejaría `INVALID` con un `INVALID_OUTPUT` falso. Se implementa con un parámetro de `storedFor` (por ejemplo `mode: 'noData'`) o filtrando antes de llamarlo; no cambia `StoredSeriesStatus`.

4. **Resultado de la corrida sin datos** (sin cambios en `ForecastRun`, la transición `NO_DATA` ya existe):

   | Campo | Valor |
   |---|---|
   | `status` | `INSUFFICIENT_DATA` (transición `NO_DATA`, `RUNNING → INSUFFICIENT_DATA`, terminal) |
   | `failureReason` | `null` (no se escribe; un reintento previo pudo dejar un motivo: ver decisión 6) |
   | `seriesPublished` / `seriesInsufficient` / `seriesInvalid` | `0` / cantidad de series principales guardadas / `0` |
   | `asOfPeriod` | `history.lastFinished` (último periodo terminado con datos del workspace; `null` si no hay ninguno) |
   | `completedAt` | instante del reloj |
   | `datasetSnapshotId`, `serviceVersion` | `null` (no hubo petición) |
   | Operación `FORECAST` | `SUCCEEDED`, `progressPct = 100`, sin `error` |
   | Recorrido | entrada `no_data` con `runChanges(before, after)` y `runSteps(run)` sin eventos (como hoy) |
   | Outbox | ningún `forecast.ForecastGenerated.v1` |
   | Vigente | la corrida completada anterior no pasa a `SUPERSEDED` |
   | Métricas | `insufficient(seriesInsufficient)` y `observeDuration('insufficient_data', …)`; nunca `failure('invalid_output')` |

   En el escenario del nightly (transacciones de 2026-03 a 2026-08, nada en 2026-09 ni 2026-10, corrida del 2026-11-02): `seriesCount = {published: 0, insufficient: 2, invalid: 0}` (gasto total e ingreso total) y la líquida en BOB guardada `INSUFFICIENT` con `GAP_TRUNCATED`, fuera del conteo.

5. **Huecos en las líquidas.** `prepare` pasa a `prepareLiquid` el resultado de `applyGaps`: `historyFrom = gaps.periods[0]?.label ?? null` y `truncated = gaps.truncated`. En `prepareLiquid`:
   - Si `truncated` y `historyFrom === null` (el tramo vacío llega al último terminado), la serie de cada moneda se evalúa con `values = []`.
   - Si `truncated` y hay `historyFrom`, se descartan los periodos con `label < historyFrom` antes de rellenar con ceros.
   - Sin `truncated`, nada cambia.

   `ReadinessGate.evaluateLiquid` recibe `truncated?: boolean` y, si es `true`, agrega `{code: 'GAP_TRUNCATED', missingForSimple: null, missingForModel: null}` a `readinessReasons`, igual que `evaluate`. El periodo de referencia de los huecos es el de la historia principal (`PeriodSeriesBuilder`, `active` = alguna transacción del workspace), que usa el mismo `startDay` que `VariableLiquidOutflowBuilder`, así que las etiquetas coinciden.

6. **`failureReason` tras reintentos.** `failAttempt` con `RETRY` deja `failureReason` en la corrida `REQUESTED`. Si el intento siguiente termina sin datos, `noData` no lo limpia hoy. Como el requirement nuevo pide «sin motivo de falla», `ForecastRun.noData` DEBE poner `failureReason: null` (como ya hace `complete`). Es un cambio de una línea en el dominio, con su test.

7. **`INVALID_OUTPUT` sin cambios.** Con series principales enviadas, `finishComplete` sigue igual: `published === 0` ⇒ `FAILED` (`INVALID_OUTPUT`), aunque una líquida haya vuelto válida (requirement «Resultado validado antes de publicarse» del change 64).

8. **UI sin cambios de código.** La vista ya cumple el requirement «Corrida sin datos suficientes informada sin error»; el change agrega su prueba de componente (TC-FORECAST-SERVICE-047 y -048). Las cadenas `Forecasts.service.states.INSUFFICIENT_DATA` existen en es/en/pt.

## Contratos

Ninguno nuevo ni modificado.

- OpenAPI: `ForecastRunStatus` ya es `x-extensible-enum` con `INSUFFICIENT_DATA`; `ForecastRunSummary.failureReason` ya admite `null`; los motivos de preparación ya incluyen `GAP_TRUNCATED`. `pnpm contract:breaking` debe seguir limpio sin tocar el YAML.
- Eventos: `forecast.ForecastGenerated.v1` sin cambios (solo al completarse).
- Contrato interno con el servicio (`contracts/ml/`): sin cambios; en la corrida sin datos no hay petición.
- `ErrorCode`: sin valores nuevos.

## Riesgos / Trade-offs

- **Menos historia para la banda del flujo de caja.** Un workspace con un tramo vacío de 2 o más periodos verá la banda con la historia posterior al tramo o, si es reciente, sin banda (`predicted.reason = INSUFFICIENT_DATA` cuando la corrida vigente no tiene la serie con datos). Es lo que pedía la spec del change 66; hoy la banda se calculaba con ceros que no son gasto real.
- **Corrida sin datos tras una vigente vieja.** Si la vigente tiene más de 35 días, la vista la sigue marcando desactualizada por antigüedad; eso no cambia.
- **Pregunta 1 de docs/88.** Si el owner elige que el ingreso no cuente, cambia el predicado de la decisión 1 (solo gasto) y un workspace con ingreso y sin gasto termina `INSUFFICIENT_DATA`. El cambio queda acotado a `isPrincipalSeries` y a sus tests.

## Plan de migración

Sin migraciones ni cambios de datos. Las corridas `FAILED` (`INVALID_OUTPUT`) ya guardadas quedan como están; la próxima corrida programada o manual del workspace termina `INSUFFICIENT_DATA`. Se despliega con el worker; el servicio Python no cambia.

**Archivado en orden.** Los 3 requirements son ADDED con nombres que no existen en ningún otro change, así que no dependen de que la capability ya esté en `openspec/specs/` para validarse. Para que la spec principal quede coherente, este change se archiva **después de los changes 64, 65 y 66** (el 64 crea `forecast/expense-forecasting`; el 66 define la serie líquida que este change ajusta) y puede archivarse antes o después del 67, que no toca estos requirements. Si al llegar el momento el 64 sigue sin archivar (espera el despliegue N1 y TC-PLATFORM-MLSERVICE-005..007), este change queda implementado y fusionado sin archivar, como los 65 y 66, y se archiva en la misma tanda. El archivo crea o completa la spec; si la crea, se reemplaza el `## Purpose` «TBD» por el propósito real.

## Preguntas abiertas

Las tres de [docs/88](../../../docs/88-forecast-insufficient-data-decision.md) § «Preguntas que siguen abiertas». Ninguna bloquea; el change aplica la recomendación de cada una:

1. Ingreso total como serie principal: (A) sí (decisión 1). Afecta las tareas 2.2 y 3.1.
2. Líquidas con datos y ninguna principal: (A) `INSUFFICIENT_DATA` sin llamar al servicio y sin guardar las líquidas enviables (decisiones 2 y 3). Afecta la tarea 3.1.
3. Motivo en la vista sin pronóstico vigente: (A) sin cambios en este change.
