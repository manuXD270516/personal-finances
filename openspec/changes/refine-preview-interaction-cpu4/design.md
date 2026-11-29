# Diseño: refine-preview-interaction-cpu4

## Contexto

Change 87 de [docs/03](../../../docs/03-openspec-strategy.md) §7. Lo pidió el owner con D524 ([docs/86](../../../docs/86-ui-lotes-y-seguimientos-decisions.md), pregunta 8 de [docs/85](../../../docs/85-ui-lotes-l6-l7-questions.md)). Solo toca la capa interface de `apps/web` y la suite `inp` de `tests/e2e`.

As-built (change 83, tarea 7.7, mediana de 3 corridas locales en Chromium con 2 000 filas y transiciones activas):

| Flujo | Escritorio | CPU ×4 |
|---|---|---|
| Abrir fila (decidir un posible duplicado) | 128 ms | **736 ms** |
| Filtrar (filas nuevas) | 96 ms | **640 ms** |
| Aprobar | 32 ms | 144 ms |
| Edición masiva | 32 ms | 136 ms |

- `tests/e2e/specs/inp.spec.ts` mide los cuatro flujos con un `PerformanceObserver` de Event Timing (`tests/e2e/src/inp.ts`) y repite con `Emulation.setCPUThrottlingRate` ×4 (`SLOW_CPU_RATE`). El informe marca 200 y 500 ms y nunca falla. Corre en el proyecto `inp`, fuera del job de PR.
- «Abrir fila» pulsa el primer botón de decisión de una fila `DUPLICATE_PROBABLE`; el comentario del spec dice que la decisión «reescribe la tabla con todas las filas cargadas». `ReviewStep.tsx` guarda las filas en estado, y `PreviewTable.tsx` dibuja todas las filas cargadas en cada render.
- «Filtrar» cambia `filter` en `ReviewStep` (`setFilter({ ...filter, classification })`), que vuelve a pedir la vista previa con la consulta del filtro y reemplaza las filas con `swap` (transición del change 83, `useSwapTransition`). INP mide el cuadro de la interacción, no la llegada de la respuesta.
- Restricciones vigentes: sin paginar la vista previa (pregunta 7 de docs/82), sin `content-visibility` en filas (change 81), política de navegadores de D500, CSP sin `<style>` ni `<script>` en línea, sin dependencias nuevas.

## Objetivos / No objetivos

**Objetivos:** mediana ≤ 500 ms con la CPU ×4 en «abrir fila» y «filtrar»; sin regresión de los cuatro flujos en escritorio (≤ 200 ms) ni de «aprobar» y la edición masiva con la CPU ×4 (≤ 500 ms); mismo resultado visible y mismo foco.

**No objetivos:** virtualización o paginación, cambios de API, otras pantallas, cambiar el objetivo de 200 ms de NFR-PERF-004, volver la medición bloqueante.

## Decisiones

1. **Perfilar antes de cambiar.** Con la CPU ×4 y 2 000 filas, una traza de rendimiento de Chromium (`page.context().tracing` o el panel Performance) de cada flujo, para separar el tiempo de React (render y commit), el de estilos y diseño, y el de la transición del change 83 (captura de la vista). La tarea 3.1 anota el reparto. Las decisiones 2 a 4 se aplican en el orden que indique el perfil y se para cuando se alcanza el objetivo.
2. **Decidir una fila vuelve a dibujar solo esa fila.** La fila de la vista previa pasa a un componente memorizado (`React.memo`) cuyas propiedades son la fila y su decisión, más manejadores estables (`useCallback` con la actualización funcional del estado, sin cerrar sobre la lista). El estado de las filas se actualiza por id sin recrear los objetos de las demás filas. Así, decidir una fila no vuelve a dibujar las otras 1 999.
3. **Filtrar en dos tiempos.** El control del filtro cambia su estado visible (`aria-pressed`) en el mismo cuadro del clic; la actualización de la lista se marca como trabajo de baja prioridad (`startTransition` de React) para que el navegador pinte el control antes. Cuando llega la respuesta, la lista se reemplaza entera (como hoy, con `swap`). No se muestra una mezcla de filas: mientras tanto se ve el resultado anterior completo.
4. **Transición de la vista previa.** Si el perfil muestra que la captura de la transición del change 83 es una parte relevante del costo con la CPU ×4, la vista previa del import se agrega a la lista de vistas sin transición (`VIEW_TRANSITION_EXCLUDED` de `src/ui/common/motion.ts`), que el requirement del 83 ya admite. Se anota en la tarea 3.3.
5. **Ceder el hilo solo si hace falta.** Si tras 2 a 4 queda una tarea larga propia (no de React), se parte con `scheduler.yield()` cuando existe y `setTimeout(0)` como respaldo, sin polyfill (D500).
6. **Informe con el objetivo nuevo.** `inpReport` gana el estado frente a 500 ms en la columna con la CPU ×4 para «abrir fila» y «filtrar» (ya existe el aviso de 500 ms; se rotula como objetivo del change 87). La suite sigue sin fallar por el valor. Las medianas se anotan en la tarea 6.1, como en el change 83.
7. **Pruebas de resultado.** Tests de componentes de `ReviewStep`/`PreviewTable` con 2 000 filas sintéticas: decidir tres filas seguidas (las tres con decisión y el foco en el último control), y un contador de renders (o `React.Profiler`) que muestra que decidir una fila no vuelve a dibujar las demás. El filtro se prueba con una respuesta simulada que tarda: el botón queda activo enseguida y la lista nunca contiene filas de los dos resultados.

## Riesgos / Trade-offs

- **Fila memorizada con datos viejos.** Si la fila depende de un dato que no está en sus propiedades (por ejemplo, la categoría elegida en la edición masiva), no se volvería a dibujar. Mitigación: las propiedades de la fila incluyen todo lo que muestra; TC-PLATFORM-PREVIEWCPU-004 y los tests de imports existentes.
- **Resultado anterior visible tras filtrar.** Con `startTransition`, durante la espera se ve la lista anterior. Es lo que pasa hoy mientras llega la respuesta; el control activo indica que el filtro se aplicó.
- **Medición local.** La CPU ×4 es una emulación en la PC de desarrollo; los valores varían por la carga de la máquina. Se toman 3 corridas completas y la mediana, como en los changes 81, 83 y 84.

## Plan de migración

Sin migraciones de datos ni de contratos. Un PR; vuelta atrás: revertir el PR.

## Preguntas abiertas

Ninguna que bloquee. **Condicional:** si con las decisiones 2 a 5 alguna de las dos medianas sigue por encima de 500 ms, se para y se pregunta al owner antes de cambiar el enfoque (virtualizar la lista, paginar la vista previa o aceptar el valor), con el perfil de la tarea 3.1 como dato.
