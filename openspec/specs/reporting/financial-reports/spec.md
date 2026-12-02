# reporting/financial-reports Specification

## Purpose
Ofrece los reportes financieros de PFOS en la moneda de reporte, conciliados con el ledger y exportables: por etiqueta, por cuenta, tendencias, comisiones, progreso de metas, evolución de deudas, costos recurrentes, suscripciones y costo de conversiones, más las vistas guardadas por usuario (add-financial-reports-extended, Phase 7). Los reportes núcleo de `add-financial-reports` se suman a esta capability cuando ese change se archive.

## Requirements

### Requirement: Reporte de gastos por etiqueta
El sistema DEBE (MUST) informar el gasto del rango por etiqueta, por moneda nativa y consolidado, con coincidencia de las porciones con cualquiera de las etiquetas pedidas o con todas; como una porción con varias etiquetas suma en cada una, el reporte DEBE (MUST) avisar que los totales por etiqueta no son aditivos y NO DEBE (MUST NOT) presentar su suma como gasto total. El drill-down DEBE (MUST) llevar de la etiqueta a sus categorías y a sus porciones.
Trace: FR-REPORTING-008 · Priority: Should

#### Scenario: Viaje con un gasto compartido con trabajo
- **CUANDO** en 2026-10 un hotel de 800.00 BOB lleva las etiquetas "Viaje Cusco" y "Trabajo" y una comida de 200.00 BOB lleva solo "Viaje Cusco"
- **ENTONCES** el reporte informa "Viaje Cusco" 1000.00 BOB y "Trabajo" 800.00 BOB con el aviso de no aditividad

#### Scenario: Coincidencia con todas las etiquetas
- **CUANDO** se pide el reporte con coincidencia con todas de "Viaje Cusco" y "Trabajo"
- **ENTONCES** el gasto informado es 800.00 BOB

### Requirement: Reporte de gastos por cuenta
El sistema DEBE (MUST) informar el gasto del rango por cuenta desde la que se pagó, con su tipo y su institución, desglosado por categoría, por moneda nativa y consolidado; la suma de las cuentas DEBE (MUST) ser igual al gasto total del rango con los mismos filtros.
Trace: FR-REPORTING-008 · Priority: Should

#### Scenario: Banco y tarjeta en octubre
- **CUANDO** en 2026-10 se gastaron 3300.00 BOB desde "Banco BOB" en "Supermercado" y 500.00 BOB con "Tarjeta Andina" en "Restaurantes"
- **ENTONCES** el reporte informa "Banco BOB" 3300.00 BOB y "Tarjeta Andina" 500.00 BOB (tipo tarjeta de crédito), que suman el gasto total de 3800.00 BOB

### Requirement: Reporte de tendencias mensuales
El sistema DEBE (MUST) informar el gasto por categoría y por periodo para 6, 12 o 24 periodos, mostrando como series las 7 categorías con mayor gasto del rango y agrupando el resto en "Otras categorías", con la opción de normalizar cada periodo por sus días; cada celda (categoría y periodo) DEBE (MUST) ofrecer drill-down.
Trace: FR-REPORTING-008, FR-REPORTING-009 · Priority: Should

#### Scenario: Febrero y marzo normalizados por día
- **CUANDO** "Supermercado" tuvo 2800.00 BOB en 2026-02 (28 días) y 3100.00 BOB en 2026-03 (31 días) y se normaliza por día
- **ENTONCES** ambos periodos informan 100.00 BOB por día para "Supermercado"

#### Scenario: Nueve categorías
- **CUANDO** el rango tiene gasto en 9 categorías
- **ENTONCES** el reporte informa 7 series de categoría y una serie "Otras categorías" con la suma de las 2 restantes

### Requirement: Reporte de comisiones
El sistema DEBE (MUST) informar el gasto en comisiones del rango por tipo (comisión de conversión, comisión de transferencia, interés y cargos de préstamos, intereses y cargos de tarjetas y gastos en las categorías de comisiones) y por mes, por moneda nativa y consolidado, más el total de los últimos 12 meses completos; cada porción DEBE (MUST) contarse en un solo tipo, y una porción identificada como cargo de una tarjeta DEBE (MUST) contarse como interés y cargos de tarjetas aunque su categoría sea de comisiones. Los gastos de una tarjeta que no son cargos registrados o adoptados NO DEBEN (MUST NOT) contarse como intereses y cargos de tarjetas, aunque estén en "Intereses pagados".
Trace: FR-REPORTING-008, FR-DEBT-013 · Priority: Should

#### Scenario: Comisiones de octubre
- **CUANDO** en 2026-10 hubo una comisión de conversión de 2.00 BOB, una comisión de transferencia de 5.00 BOB, una cuota con 320.00 BOB de interés y 80.00 BOB de cargos y un gasto de 15.00 BOB en "Comisiones bancarias"
- **ENTONCES** el reporte de 2026-10 informa conversión 2.00 BOB, transferencia 5.00 BOB, préstamos 400.00 BOB, categorías de comisiones 15.00 BOB y un total de 422.00 BOB

#### Scenario: Intereses y cargos de tarjeta en octubre
- **CUANDO** además en 2026-10 se registró en "Visa Oro BOB" el cargo del 2026-10-25 de 4.00 BOB de interés y 0.80 BOB de seguro
- **ENTONCES** el reporte de 2026-10 informa tarjetas 4.80 BOB y un total de 426.80 BOB, sin cambiar los demás tipos

#### Scenario: Cargo de tarjeta en la categoría de comisiones
- **CUANDO** en 2026-10 el único gasto en comisiones es un cargo de "Visa Oro BOB" de 12.00 BOB de comisiones, con su porción en "Comisiones"
- **ENTONCES** el reporte de 2026-10 informa tarjetas 12.00 BOB, categorías de comisiones 0.00 BOB y un total de 12.00 BOB

#### Scenario: Interés cargado a mano sin adoptar
- **CUANDO** en 2026-10 el único gasto de "Visa Oro BOB" en "Intereses pagados" es un gasto manual de 4.80 BOB que no se adoptó como cargo
- **ENTONCES** el reporte de 2026-10 informa tarjetas 0.00 BOB y un total de 0.00 BOB

#### Scenario: Cargo anulado
- **CUANDO** el cargo de 4.80 BOB del 2026-10-25 de "Visa Oro BOB" se anula
- **ENTONCES** el reporte de 2026-10 informa tarjetas 0.00 BOB

### Requirement: Reporte de metas de ahorro
El sistema DEBE (MUST) informar por meta y por mes los aportes, los retiros y el acumulado al cierre del mes en la moneda de la meta, junto con el acumulado esperado según la línea recta desde la fecha de inicio hasta la fecha objetivo y el estado de avance; las reasignaciones entre metas NO DEBEN (MUST NOT) contarse como aportes nuevos. El drill-down DEBE (MUST) listar los movimientos de la meta del mes.
Trace: FR-REPORTING-008, FR-GOALS-003 · Priority: Should

#### Scenario: Meta de viaje
- **CUANDO** la meta "Viaje" tiene objetivo 5000.00 BOB, inicio 2026-07-01, fecha objetivo 2027-06-30 y aportes de 500.00 BOB en julio, 500.00 BOB en agosto, ninguno en septiembre y 1000.00 BOB en octubre de 2026 con un retiro de 200.00 BOB en octubre
- **ENTONCES** el reporte informa acumulados de 500.00, 1000.00, 1000.00 y 1800.00 BOB al cierre de julio, agosto, septiembre y octubre
- **Y** el acumulado esperado y el estado de avance de cada mes son los que calcula la regla de seguimiento de la meta a ese cierre

### Requirement: Reporte de evolución de deudas
El sistema DEBE (MUST) informar por deuda (préstamo o tarjeta) y por mes el saldo pendiente al cierre del mes según el ledger; para los préstamos, el principal y el interés pagados en el mes según el desglose de sus pagos; y para las tarjetas, el interés y los demás cargos (comisiones, seguro e impuestos) cargados en el mes según sus cargos vigentes. Todo DEBE (MUST) informarse por moneda nativa y consolidado en la moneda de reporte con la tasa de cada cierre para saldos y de la fecha de cada pago o cargo para lo pagado y lo cargado; lo pagado NO DEBE (MUST NOT) informarse para las tarjetas ni lo cargado para los préstamos.
Trace: FR-REPORTING-008, FR-DEBT-013 · Priority: Should

#### Scenario: Crédito auto en dos meses
- **CUANDO** "Crédito auto" tenía 20000.00 BOB pendientes al 2026-08-31 y se pagaron en septiembre 1100.00 BOB de principal y 320.00 BOB de interés y en octubre 1110.00 BOB de principal y 310.00 BOB de interés
- **ENTONCES** el reporte informa pendiente 18900.00 BOB al cierre de septiembre y 17790.00 BOB al cierre de octubre, con interés pagado de 320.00 BOB y 310.00 BOB

#### Scenario: Tarjeta con intereses cargados
- **CUANDO** "Visa Oro BOB" tiene el cargo vigente del 2026-10-25 de 4.00 BOB de interés y 0.80 BOB de seguro y ningún otro cargo en 2026-09 ni 2026-10
- **ENTONCES** el reporte informa para "Visa Oro BOB" interés cargado 0.00 BOB y otros cargos 0.00 BOB en septiembre, e interés cargado 4.00 BOB y otros cargos 0.80 BOB en octubre
- **Y** lo pagado de "Visa Oro BOB" no se informa en ningún mes

### Requirement: Reporte de costos recurrentes
El sistema DEBE (MUST) informar el costo mensual y anual normalizado de cada compromiso recurrente de egreso activo, con su categoría y frecuencia, ordenado por costo mensual, y el total mensual y anualizado, valorados con la tasa vigente al consultar; los compromisos pausados o cancelados NO DEBEN (MUST NOT) sumar y los de monto variable DEBEN (MUST) contarse aparte sin monto. El drill-down DEBE (MUST) llevar del compromiso a sus ocurrencias y a las transacciones emparejadas.
Trace: FR-REPORTING-008, FR-COMMITMENTS-011 · Priority: Should

#### Scenario: Tres compromisos en dos monedas
- **CUANDO** hay un servicio de streaming de 69.00 BOB mensual, un seguro de 1200.00 BOB anual y un gimnasio de 50.00 USD mensual activos, una suscripción pausada de 30.00 BOB mensual y la tasa USD/BOB vigente es 10.00
- **ENTONCES** el costo mensual total es 669.00 BOB y el anualizado 8028.00 BOB, sin la suscripción pausada

### Requirement: Reporte de evolución de suscripciones
El sistema DEBE (MUST) informar por mes el costo mensual normalizado de las suscripciones activas al cierre del mes, valorado con la tasa de ese cierre, junto con los eventos del mes: altas, bajas y cambios de precio con el precio anterior y el nuevo.
Trace: FR-REPORTING-008, FR-COMMITMENTS-011 · Priority: Should

#### Scenario: Aumento, alta y baja
- **CUANDO** al cierre de julio de 2026 están activas una suscripción de música de 25.00 BOB y una de video de 69.00 BOB mensuales, la de música sube a 30.00 BOB el 2026-08-01, se da de alta una de 50.00 BOB mensual el 2026-09-10 y se da de baja la de video el 2026-10-05
- **ENTONCES** el costo mensual al cierre es 94.00 BOB en julio, 99.00 BOB en agosto, 149.00 BOB en septiembre y 80.00 BOB en octubre
- **Y** los eventos son el aumento de 25.00 a 30.00 BOB en agosto, el alta en septiembre y la baja en octubre

### Requirement: Reporte de conversiones de moneda y cripto
El sistema DEBE (MUST) informar por conversión posteada del rango su tasa efectiva y su tasa de referencia registrada (para comparar en el tiempo) y por mes el costo de convertir (spread más comisiones) con las mismas reglas del análisis de costo de conversiones; las conversiones sin referencia DEBEN (MUST) listarse sin punto de comparación y NO DEBEN (MUST NOT) estimarse.
Trace: FR-REPORTING-008, FR-FX-011 · Priority: Should

#### Scenario: Octubre con dos ventas por Binance P2P
- **CUANDO** en 2026-10 se vendieron 100.000000 USDT a 11.90 y 300.000000 USDT a 11.94, ambas con referencia 12.00, y la segunda con comisión de 2.00 BOB
- **ENTONCES** el reporte lista los dos puntos (11.90 frente a 12.00 y 11.94 frente a 12.00) y un costo de 2026-10 de 30.00 BOB

### Requirement: Reportes ampliados en el catálogo
Con este change, los reportes de gastos por etiqueta, gastos por cuenta, tendencias mensuales, metas de ahorro, evolución de deudas, costos recurrentes, evolución de suscripciones, conversiones de moneda y cripto y comisiones DEBEN (MUST) figurar como disponibles en el catálogo; el reporte de pronóstico vs real DEBE (MUST) seguir planificado para Phase 8.
Trace: FR-REPORTING-008, FR-REPORTING-001 · Priority: Should

#### Scenario: Catálogo completo de Phase 7
- **CUANDO** un miembro consulta el catálogo
- **ENTONCES** 15 reportes figuran como disponibles y "Pronóstico vs real" como planificado para Phase 8

### Requirement: Vistas de los reportes ampliados en la aplicación
La aplicación DEBE (MUST) ofrecer cada reporte ampliado en la sección de reportes con la barra de filtros común, su gráfico con una tabla de datos equivalente, su drill-down y su exportación, en español, inglés y portugués, accesible y usable en móvil.
Trace: FR-REPORTING-008, NFR-USAB-101, NFR-USAB-105 · Priority: Should

#### Scenario: De la etiqueta a la porción
- **CUANDO** el owner abre "Gastos por etiqueta" de 2026-10, toca "Viaje Cusco" y luego "Alojamiento"
- **ENTONCES** ve la porción del hotel de 800.00 BOB y llega al detalle de la transacción

### Requirement: Vistas guardadas de reportes
Un miembro del workspace DEBE (MUST) poder guardar con un nombre una combinación de reporte, rango relativo o fijo, agrupación, comparación, moneda de reporte y filtros, y luego listarla, abrirla con los mismos parámetros, renombrarla y borrarla. El nombre DEBE (MUST) ser único por usuario y reporte (`SAVED_VIEW_NAME_TAKEN`) y cada usuario DEBE (MUST) tener como máximo 50 vistas por workspace (`SAVED_VIEW_LIMIT_EXCEEDED`). Una vista guardada NO DEBE (MUST NOT) guardar montos ni resultados.
Trace: FR-REPORTING-019 · Priority: Should

#### Scenario: Guardar y abrir los gastos del viaje
- **CUANDO** el owner guarda "Gastos del viaje" con el reporte de gastos por etiqueta, la etiqueta "Viaje Cusco" y el rango "últimos 3 meses"
- **ENTONCES** la vista aparece en su lista y al abrirla el reporte se pide con esos parámetros, con el rango calculado desde hoy

#### Scenario: Nombre repetido
- **CUANDO** el owner guarda otra vista del mismo reporte con el nombre "Gastos del viaje"
- **ENTONCES** se rechaza con `SAVED_VIEW_NAME_TAKEN`

#### Scenario: Vista 51
- **CUANDO** el owner ya tiene 50 vistas en el workspace y guarda otra
- **ENTONCES** se rechaza con `SAVED_VIEW_LIMIT_EXCEEDED`

### Requirement: Vistas guardadas personales y aisladas
Las vistas guardadas DEBEN (MUST) ser visibles solo para el usuario que las creó dentro de su workspace; otro miembro del mismo workspace o un usuario de otro workspace NO DEBE (MUST NOT) listarlas, abrirlas ni modificarlas. Un filtro de una vista que apunte a una categoría, cuenta, etiqueta o contraparte archivada o inexistente DEBE (MUST) avisarse al abrirla sin fallar.
Trace: FR-REPORTING-019, NFR-SEC-003 · Priority: Should

#### Scenario: Vista de otro miembro
- **CUANDO** un EDITOR del mismo workspace intenta abrir la vista "Gastos del viaje" del owner
- **ENTONCES** la petición se rechaza como inexistente

#### Scenario: Etiqueta archivada
- **CUANDO** la etiqueta "Viaje Cusco" se archiva y el owner abre "Gastos del viaje"
- **ENTONCES** el reporte se muestra con el aviso de que el filtro usa una etiqueta archivada

### Requirement: Exportación PDF de un reporte
Un miembro del workspace DEBE (MUST) poder exportar un reporte como PDF con su título, rango, filtros, la tabla de datos, la política de conversión y las tasas usadas, generado en el momento sin almacenarse.
Trace: FR-REPORTING-013 · Priority: Could

#### Scenario: PDF de ingresos y gastos
- **CUANDO** un VIEWER exporta como PDF el reporte de ingresos y gastos de 2026-10
- **ENTONCES** obtiene un PDF con ingreso 12000.00 BOB, gasto 3800.00 BOB, ahorro 8200.00 BOB, la política de tasa de la fecha de cada movimiento y la tasa USD/BOB 10.00 usada

### Requirement: Reconciliación de los reportes ampliados con el ledger
Los reportes ampliados DEBEN (MUST) cuadrar con el ledger: la suma por cuenta y la suma por tipo de comisión no superan el gasto y la primera es igual a él; el saldo pendiente de cada deuda al cierre de cada mes es el saldo contable de su cuenta; el interés y los cargos de las tarjetas del reporte de deudas suman, por mes y moneda, lo mismo que el tipo de intereses y cargos de tarjetas del reporte de comisiones; el acumulado de cada meta es la suma de sus movimientos; y todo drill-down suma su cifra. La verificación DEBE (MUST) sumarse a la del núcleo sobre ledgers aleatorios, el dataset Demo y el nightly con el dataset grande.
Trace: FR-REPORTING-008, FR-REPORTING-010, NFR-DATA-008 · Priority: Should

#### Scenario: Gasto por cuenta igual al total
- **CUANDO** el gasto en BOB de 2026-10 según el ledger es 3800.00 BOB
- **ENTONCES** la suma de las cuentas del reporte de gastos por cuenta en BOB es 3800.00 BOB

#### Scenario: Cargos de tarjeta iguales en los dos reportes
- **CUANDO** en 2026-10 "Visa Oro BOB" tiene cargos vigentes por 4.80 BOB y "Visa Oro USD" por 1.25 USD
- **ENTONCES** el reporte de deudas suma 4.80 BOB y 1.25 USD de interés y cargos de tarjetas en 2026-10 y el tipo tarjetas del reporte de comisiones informa 4.80 BOB y 1.25 USD en 2026-10

### Requirement: Rendimiento de los reportes ampliados
Con el dataset grande, cada reporte ampliado de 12 periodos (24 para tendencias) DEBE (MUST) responder con p95 ≤ 800 ms y su drill-down con p95 ≤ 300 ms, medidos en el nightly sin consumidores de eventos adicionales.
Trace: NFR-PERF-006 · Priority: Should

#### Scenario: Tendencias de 24 meses
- **CUANDO** el nightly pide las tendencias mensuales de los 24 meses completos más recientes del dataset grande
- **ENTONCES** el p95 es como máximo 800 ms

### Requirement: Catálogo de reportes con su disponibilidad
El sistema DEBE (MUST) exponer el catálogo de los 16 reportes de Reporting con su número, nombre, propósito y estado: disponible, parcial (otra vista existente cubre parte del reporte y se enlaza) o planificado (con la fase o el change en que llega). Un reporte planificado NO DEBE (MUST NOT) mostrar cifras, gráficos ni ceros de relleno.
Trace: FR-REPORTING-008, FR-REPORTING-001 · Priority: Must

#### Scenario: Catálogo al terminar este change
- **CUANDO** un miembro consulta el catálogo de reportes
- **ENTONCES** recibe 16 reportes, con "Ingresos vs gastos", "Presupuesto vs real", "Gastos por categoría", "Flujo de caja", "Patrimonio neto" e "Historial de saldo de cuenta" disponibles
- **Y** "Pronóstico vs real" figura como planificado para Phase 8, sin cifras

#### Scenario: Reporte cubierto en parte por una vista existente
- **CUANDO** el reporte "Conversiones de moneda y cripto" aún no está completo y existe la vista de costo de conversiones
- **ENTONCES** el catálogo lo informa como parcial con el enlace a esa vista

### Requirement: Filtros comunes de los reportes
Todo reporte basado en flujos DEBE (MUST) aceptar los filtros de rango de fechas, cuentas, monedas, categorías (una categoría incluye sus subcategorías), etiquetas (coincidencia con cualquiera) y contrapartes, y DEBE (MUST) aplicar los mismos filtros a cada lado de una comparación y a su drill-down. Un filtro con un identificador de otro workspace o inexistente NO DEBE (MUST NOT) revelar su existencia y no coincide con ningún movimiento.
Trace: FR-REPORTING-008, FR-REPORTING-010 · Priority: Must

#### Scenario: Filtro por cuenta
- **CUANDO** en 2026-10 se gastaron 3300.00 BOB desde "Banco BOB" y 500.00 BOB con "Tarjeta Andina" y se pide el reporte de ingresos y gastos filtrado por "Tarjeta Andina"
- **ENTONCES** el gasto de 2026-10 es 500.00 BOB

#### Scenario: Filtro por categoría con subcategorías
- **CUANDO** "Supermercado" tiene la subcategoría "Mayorista" con 1000.00 BOB de gasto y "Supermercado" tiene 2300.00 BOB propios en 2026-10, y se filtra por "Supermercado"
- **ENTONCES** el gasto de 2026-10 es 3300.00 BOB

### Requirement: Periodos de los reportes
Los reportes temporales DEBEN (MUST) agrupar por periodo financiero del workspace por defecto o por mes calendario si se pide, asignando cada movimiento por su fecha de negocio en la zona horaria del workspace; el rango NO DEBE (MUST NOT) superar 24 periodos y un rango mayor DEBE (MUST) rechazarse con `VALIDATION_FAILED`. El periodo que contiene hoy DEBE (MUST) marcarse como parcial.
Trace: FR-REPORTING-009, FR-PLANNING-001 · Priority: Must

#### Scenario: Mes financiero que empieza el día 25
- **CUANDO** el mes financiero del workspace empieza el día 25 y hay un gasto de 120.00 BOB con fecha de negocio 2026-10-27
- **ENTONCES** por periodo financiero el gasto pertenece al periodo del 2026-10-25 al 2026-11-24
- **Y** por mes calendario pertenece a octubre de 2026

#### Scenario: Rango de 25 periodos
- **CUANDO** se pide un reporte mensual desde 2024-10 hasta 2026-10
- **ENTONCES** la petición se rechaza con `VALIDATION_FAILED`

### Requirement: Reglas de flujos comunes a los reportes
Los reportes de ingresos y gastos DEBEN (MUST) contar solo movimientos de transacciones posteadas, conciliadas o confirmadas; NO DEBEN (MUST NOT) contar como ingreso ni gasto el principal de transferencias, conversiones, pagos de tarjeta ni pagos de principal de préstamos, ni saldos iniciales, ajustes o transacciones pendientes; DEBEN (MUST) contar como gasto las comisiones de transferencias y conversiones y los intereses y cargos de préstamos; y un reembolso DEBE (MUST) restar del gasto de su categoría en el periodo de la fecha del reembolso.
Trace: FR-REPORTING-008, FR-TRANSACTIONS-016 · Priority: Must

#### Scenario: Movimientos que no son ingreso ni gasto
- **CUANDO** en 2026-10 hay un sueldo de 12000.00 BOB, una transferencia de 1000.00 BOB a "Plazo fijo", un pago de tarjeta de 500.00 BOB, una conversión de 100.000000 USDT a 1190.00 BOB con comisión de 2.00 BOB y un gasto pendiente de 300.00 BOB
- **ENTONCES** el ingreso de 2026-10 es 12000.00 BOB y el gasto es 2.00 BOB en la categoría de comisiones

#### Scenario: Reembolso en el mes siguiente
- **CUANDO** un gasto de 400.00 BOB en "Supermercado" es del 2026-09-28 y su reembolso de 400.00 BOB es del 2026-10-02
- **ENTONCES** "Supermercado" suma 400.00 BOB en 2026-09 y −400.00 BOB en 2026-10

### Requirement: Reporte de ingresos y gastos
El sistema DEBE (MUST) informar por cada periodo del rango (o por semana ISO de lunes a domingo si se pide) el ingreso, el gasto, el ahorro (ingreso menos gasto) y la tasa de ahorro (ahorro sobre ingreso, en porcentaje con 1 decimal HALF_EVEN), por moneda nativa y consolidados en la moneda de reporte. Con ingreso cero o negativo la tasa de ahorro DEBE (MUST) informarse como sin definir, nunca como 0 % ni como un valor infinito.
Trace: FR-REPORTING-008 · Priority: Must

#### Scenario: Octubre con un gasto en dólares
- **CUANDO** en 2026-10 de un workspace con moneda de reporte BOB hubo un sueldo de 12000.00 BOB, gastos de 3500.00 BOB en "Supermercado", un reembolso de 200.00 BOB en "Supermercado" y un gasto de 50.00 USD en "Restaurantes" el 2026-10-15 con tasa USD/BOB de 10.00 al cierre de ese día
- **ENTONCES** el reporte de 2026-10 informa en BOB nativo ingreso 12000.00 y gasto 3300.00, en USD nativo gasto 50.00
- **Y** consolidado en BOB ingreso 12000.00, gasto 3800.00, ahorro 8200.00 y tasa de ahorro 68.3 %

#### Scenario: Mes sin ingresos
- **CUANDO** en 2026-11 no hubo ingresos y se gastaron 150.00 BOB
- **ENTONCES** el ahorro de 2026-11 es −150.00 BOB y la tasa de ahorro se informa como sin definir

#### Scenario: Granularidad semanal
- **CUANDO** se pide el reporte de 2026-10 por semana y el único gasto de la semana del 2026-10-12 al 2026-10-18 es el de 50.00 USD
- **ENTONCES** esa semana informa un gasto consolidado de 500.00 BOB

### Requirement: Reporte de gastos por categoría
El sistema DEBE (MUST) informar el gasto del rango por grupo de categorías, categoría y subcategoría (una categoría suma sus subcategorías), por moneda nativa y consolidado, ordenado de mayor a menor, con la opción de mostrar solo las N primeras categorías y agrupar el resto en "Otras categorías"; un neto negativo por reembolsos DEBE (MUST) mostrarse con su signo y NO DEBE (MUST NOT) ocultarse ni llevarse a cero. Las categorías archivadas DEBEN (MUST) seguir apareciendo con sus movimientos históricos.
Trace: FR-REPORTING-008 · Priority: Must

#### Scenario: Grupo Alimentación en octubre
- **CUANDO** en 2026-10 el gasto consolidado fue 3300.00 BOB en "Supermercado" y 500.00 BOB en "Restaurantes", ambas del grupo "Alimentación"
- **ENTONCES** el grupo "Alimentación" informa 3800.00 BOB con "Supermercado" 3300.00 BOB y "Restaurantes" 500.00 BOB

#### Scenario: Top 1 con el resto agrupado
- **CUANDO** se pide el reporte de 2026-10 con las 1 primeras categorías
- **ENTONCES** informa "Supermercado" 3300.00 BOB y "Otras categorías" 500.00 BOB

#### Scenario: Neto negativo
- **CUANDO** en 2026-10 "Electrónica" tiene un gasto de 100.00 BOB y un reembolso de 300.00 BOB
- **ENTONCES** "Electrónica" informa −200.00 BOB marcado como neto negativo

### Requirement: Reporte de presupuesto vs real por periodos
El sistema DEBE (MUST) informar, para cada periodo financiero del rango, las líneas del presupuesto con su referencia, su real y su estado tal como los calcula la planificación, sin recalcularlos; un periodo sin presupuesto DEBE (MUST) informarse como "Sin presupuesto" y NO DEBE (MUST NOT) mostrar referencias en cero. Este reporte DEBE (MUST) agrupar siempre por periodo financiero y rechazar el mes calendario con `VALIDATION_FAILED`.
Trace: FR-REPORTING-008, FR-PLANNING-024 · Priority: Must

#### Scenario: Septiembre con presupuesto y octubre sin presupuesto
- **CUANDO** el periodo 2026-09 tiene un presupuesto con la línea "Supermercado" de máximo 3000.00 BOB y un real de 3200.00 BOB, y el periodo 2026-10 no tiene presupuesto
- **ENTONCES** el reporte informa en 2026-09 la línea "Supermercado" con referencia 3000.00 BOB, real 3200.00 BOB y estado excedido
- **Y** informa 2026-10 como "Sin presupuesto"

#### Scenario: Agrupación por mes calendario
- **CUANDO** se pide el reporte de presupuesto vs real agrupado por mes calendario
- **ENTONCES** la petición se rechaza con `VALIDATION_FAILED`

### Requirement: Reporte de flujo de caja histórico
El sistema DEBE (MUST) informar, por periodo y por moneda, el saldo inicial y final de las cuentas líquidas seleccionadas (por defecto todas las líquidas no archivadas) y el flujo del periodo clasificado por la contrapartida de cada movimiento en: operativo (ingresos y gastos), deuda (pasivos), ahorro e inversión (activos no líquidos), cambio de moneda (conversiones) y ajustes (saldos iniciales y ajustes). Por moneda DEBE (MUST) cumplirse saldo inicial + Σ componentes = saldo final; las transferencias entre cuentas líquidas NO DEBEN (MUST NOT) aparecer como flujo. En el consolidado, la diferencia de valoración entre saldos y flujos DEBE (MUST) informarse como una línea de revalorización propia.
Trace: FR-REPORTING-008 · Priority: Must

#### Scenario: Octubre con deuda, ahorro y transferencia interna
- **CUANDO** "Banco BOB" y "Efectivo" son líquidas, el saldo líquido al 2026-09-30 es 10000.00 BOB y en 2026-10 hubo un sueldo de 12000.00 BOB, gastos netos de 3300.00 BOB, un pago de tarjeta de 500.00 BOB, una transferencia de 1000.00 BOB a "Plazo fijo" (no líquida) y una transferencia de 200.00 BOB de "Banco BOB" a "Efectivo"
- **ENTONCES** el flujo de caja de 2026-10 en BOB informa saldo inicial 10000.00, operativo 8700.00, deuda −500.00, ahorro e inversión −1000.00, cambio de moneda 0.00 y saldo final 17200.00

#### Scenario: Cuota de préstamo
- **CUANDO** desde "Banco BOB" se paga una cuota de 1500.00 BOB con 1100.00 BOB de principal, 320.00 BOB de interés y 80.00 BOB de cargos
- **ENTONCES** la cuota aporta −1100.00 BOB a deuda y −400.00 BOB a operativo

#### Scenario: Conversión entre cuentas líquidas
- **CUANDO** se venden 100.000000 USDT de "Wallet USDT" (líquida) por 1190.00 BOB depositados en "Banco BOB" y la tasa USDT/BOB de valoración de ese día es 12.00
- **ENTONCES** el componente cambio de moneda informa 1190.00 BOB en BOB y −100.000000 USDT en USDT
- **Y** consolidado en BOB el componente cambio de moneda es −10.00 BOB

### Requirement: Reporte de historial de saldo de una cuenta
El sistema DEBE (MUST) informar el saldo diario de una cuenta en su moneda para un rango de hasta 731 días, con el saldo de cierre de cada día con movimientos y el del día anterior sin movimientos, opcionalmente valorado en la moneda de reporte con la tasa de cada fecha, y DEBE (MUST) marcar los días en que cierra una conciliación de la cuenta. El saldo de cada día DEBE (MUST) ser igual al saldo contable de la cuenta a esa fecha.
Trace: FR-REPORTING-008, FR-LEDGER-012 · Priority: Must

#### Scenario: Octubre de Banco BOB
- **CUANDO** "Banco BOB" tenía 10000.00 BOB al 2026-09-30, recibió 12000.00 BOB el 2026-10-05, pagó 3500.00 BOB el 2026-10-10 y recibió un reembolso de 200.00 BOB el 2026-10-12
- **ENTONCES** el historial de 2026-10 informa 10000.00 BOB del 2026-10-01 al 2026-10-04, 22000.00 BOB del 2026-10-05 al 2026-10-09, 18500.00 BOB el 2026-10-10 y el 2026-10-11 y 18700.00 BOB desde el 2026-10-12 hasta el 2026-10-31

#### Scenario: Día con conciliación
- **CUANDO** una conciliación de "Banco BOB" con fecha de extracto 2026-10-10 está cerrada
- **ENTONCES** el día 2026-10-10 del historial lleva la marca de conciliación

### Requirement: Comparación con el periodo anterior y con el mismo periodo del año anterior
Los reportes temporales DEBEN (MUST) poder compararse con el periodo inmediatamente anterior del mismo tipo (MoM) o con el periodo que contiene la misma fecha de inicio un año antes (YoY), informando por cada cifra el valor comparado, la variación absoluta y la variación porcentual (2 decimales HALF_EVEN sobre el valor absoluto del comparado); con un valor comparado cero la variación porcentual DEBE (MUST) informarse como "nuevo" y no como un porcentaje.
Trace: FR-REPORTING-009 · Priority: Must

#### Scenario: Octubre contra septiembre
- **CUANDO** el gasto consolidado fue 3000.00 BOB en 2026-09 y 3800.00 BOB en 2026-10 y se compara 2026-10 con el periodo anterior
- **ENTONCES** la variación del gasto es 800.00 BOB y 26.67 %

#### Scenario: Octubre contra octubre del año anterior
- **CUANDO** el gasto consolidado de 2025-10 fue 4000.00 BOB y se compara 2026-10 con el año anterior
- **ENTONCES** la variación del gasto es −200.00 BOB y −5.00 %

#### Scenario: Categoría nueva
- **CUANDO** "Mascotas" no tuvo gasto en 2026-09 y tuvo 150.00 BOB en 2026-10
- **ENTONCES** la variación de "Mascotas" es 150.00 BOB y se informa como nuevo

### Requirement: Comparación con un rango personalizado
Los reportes temporales DEBEN (MUST) poder compararse con un rango personalizado de hasta 24 periodos; si los dos rangos tienen distinta cantidad de días el reporte DEBE (MUST) indicarlo y, si se pide, normalizar las cifras por día (cifra dividida por los días del rango, sin redondeo intermedio).
Trace: FR-REPORTING-009 · Priority: Must

#### Scenario: Diez días contra un mes normalizados por día
- **CUANDO** el gasto del 2026-10-01 al 2026-10-10 fue 1000.00 BOB, el del 2026-09-01 al 2026-09-30 fue 3000.00 BOB y se comparan normalizando por día
- **ENTONCES** ambos rangos informan 100.00 BOB por día y la variación es 0.00 BOB

#### Scenario: Sin normalizar
- **CUANDO** se comparan los mismos rangos sin normalizar
- **ENTONCES** la variación es −2000.00 BOB y el reporte indica que los rangos tienen 10 y 30 días

### Requirement: Promedio móvil de periodos completos
Los reportes temporales DEBEN (MUST) poder informar, para cada periodo, el promedio de los 3, 6 o 12 periodos completos inmediatamente anteriores como línea base y la variación contra ella; los periodos anteriores al primer movimiento del workspace NO DEBEN (MUST NOT) contarse y, con menos periodos completos que los pedidos, la línea base DEBE (MUST) informarse como historial insuficiente.
Trace: FR-REPORTING-009 · Priority: Must

#### Scenario: Promedio de tres meses
- **CUANDO** el gasto consolidado fue 3000.00 BOB en 2026-07, 3300.00 BOB en 2026-08 y 3000.00 BOB en 2026-09, y 3800.00 BOB en 2026-10, con promedio móvil de 3
- **ENTONCES** la línea base de 2026-10 es 3100.00 BOB y la variación es 700.00 BOB y 22.58 %

#### Scenario: Historial insuficiente
- **CUANDO** el primer movimiento del workspace es del 2026-08-03 y se pide el promedio móvil de 3 para 2026-10
- **ENTONCES** la línea base de 2026-10 se informa como historial insuficiente

### Requirement: Comparación a la fecha del periodo en curso
Cuando se compara el periodo que contiene hoy, el reporte DEBE (MUST) poder comparar los días transcurridos del periodo actual con la misma cantidad de días desde el inicio del periodo comparado, acotada a su último día.
Trace: FR-REPORTING-009, FR-REPORTING-018 · Priority: Should

#### Scenario: Quince días de octubre
- **CUANDO** hoy es 2026-10-15, el gasto del 2026-10-01 al 2026-10-15 es 1800.00 BOB y el del 2026-09-01 al 2026-09-15 fue 1500.00 BOB, y se compara a la fecha
- **ENTONCES** la variación es 300.00 BOB y 20.00 %

#### Scenario: Día 31 contra un mes de 30 días
- **CUANDO** hoy es 2026-10-31 y se compara a la fecha con septiembre
- **ENTONCES** el tramo comparado es del 2026-09-01 al 2026-09-30

### Requirement: Política de conversión explícita en cada reporte
Cada reporte DEBE (MUST) declarar en su respuesta y en su vista la política de conversión aplicada, la moneda de reporte, la ventana de vigencia de tasas y cada tasa usada con su tipo, fuente y fecha: los flujos (ingresos, gastos, ahorro, componentes del flujo de caja) DEBEN (MUST) convertirse con la tasa vigente al cierre del día de negocio de cada movimiento, agregando por moneda y día antes de convertir, y los saldos con la tasa de su fecha de valoración; el redondeo HALF_EVEN DEBE (MUST) aplicarse solo al presentar.
Trace: FR-REPORTING-011 · Priority: Must

#### Scenario: Gasto en dólares a la tasa de su fecha
- **CUANDO** el gasto de 50.00 USD es del 2026-10-15 con tasa USD/BOB de 10.00 al cierre de ese día y la tasa al 2026-10-31 es 10.50
- **ENTONCES** el reporte de 2026-10 lo valora en 500.00 BOB
- **Y** declara la política de tasa de la fecha de cada movimiento y la tasa USD/BOB 10.00 usada con su tipo, su fuente y su fecha

### Requirement: Moneda de reporte seleccionable
Un reporte DEBE (MUST) poder pedirse en cualquier moneda habilitada del workspace como moneda de reporte, por defecto la moneda base; una moneda no habilitada DEBE (MUST) rechazarse con `CURRENCY_NOT_ENABLED`. Cambiar la moneda de reporte NO DEBE (MUST NOT) cambiar las cifras por moneda nativa.
Trace: FR-REPORTING-011 · Priority: Must

#### Scenario: Reporte en dólares
- **CUANDO** USD está habilitada y el sueldo de 12000.00 BOB del 2026-10-05 se consulta con moneda de reporte USD y tasa USD/BOB de 10.00 al cierre de ese día
- **ENTONCES** el ingreso consolidado de 2026-10 es 1200.00 USD y el ingreso nativo sigue siendo 12000.00 BOB

#### Scenario: Moneda no habilitada
- **CUANDO** se pide un reporte con moneda de reporte EUR y EUR no está habilitada en el workspace
- **ENTONCES** la petición se rechaza con `CURRENCY_NOT_ENABLED`

### Requirement: Montos sin tasa fuera del consolidado
Un monto sin tasa vigente dentro de la ventana de vigencia NO DEBE (MUST NOT) convertirse 1:1 ni estimarse: DEBE (MUST) quedar fuera del consolidado, que se marca incompleto e informa los montos excluidos por moneda, y DEBE (MUST) seguir visible en la vista por moneda nativa.
Trace: FR-REPORTING-011, FR-FX-006 · Priority: Must

#### Scenario: Gasto en USDT sin tasa
- **CUANDO** el 2026-10-20 hubo un gasto de 20.000000 USDT y no hay tasa USDT/BOB en los 7 días anteriores al cierre de ese día
- **ENTONCES** el gasto consolidado de 2026-10 no incluye ese monto, el consolidado se marca incompleto e informa 20.000000 USDT excluidos
- **Y** la vista por moneda nativa informa 20.000000 USDT de gasto

### Requirement: Flujos valorados a la fecha de corte a pedido
Cuando se pida, un reporte de flujos DEBE (MUST) valorar todos los flujos con la tasa vigente al cierre de la fecha de corte del rango (último día, o hoy si el rango no terminó) y declararlo como política de fecha de corte; la vista por moneda nativa NO DEBE (MUST NOT) cambiar.
Trace: FR-REPORTING-011 · Priority: Should

#### Scenario: Gasto en dólares a la fecha de corte
- **CUANDO** se pide el reporte de 2026-10 valorado a la fecha de corte y la tasa USD/BOB al cierre del 2026-10-31 es 10.50
- **ENTONCES** el gasto de 50.00 USD se valora en 525.00 BOB y el reporte declara la política de fecha de corte 2026-10-31

### Requirement: Drill-down de una celda a sus porciones
Desde cualquier cifra de un reporte de ingresos y gastos, de gastos por categoría o de presupuesto vs real, el sistema DEBE (MUST) listar las porciones de transacción que la componen, cada una con su transacción, fecha, cuenta, categoría, contraparte, descripción, monto nativo con signo y monto valorado con la misma política del reporte, y un enlace al detalle de la transacción; la suma de las porciones DEBE (MUST) ser igual a la cifra, por moneda nativa y consolidada.
Trace: FR-REPORTING-010 · Priority: Must

#### Scenario: Supermercado de octubre
- **CUANDO** "Supermercado" informa 3300.00 BOB en 2026-10 por un gasto de 3500.00 BOB y un reembolso de 200.00 BOB, y se abre su drill-down
- **ENTONCES** se listan 2 porciones de 3500.00 BOB y −200.00 BOB cuya suma es 3300.00 BOB

#### Scenario: Transacción repartida en dos categorías
- **CUANDO** una compra de 600.00 BOB del 2026-11-03 se reparte 400.00 BOB en "Supermercado" y 200.00 BOB en "Farmacia" y se abre el drill-down de "Supermercado" de 2026-11
- **ENTONCES** se lista la porción de 400.00 BOB con el enlace a la transacción de 600.00 BOB

### Requirement: Drill-down con los mismos filtros y paginado
El drill-down DEBE (MUST) aplicar los filtros del reporte de origen, ordenar por fecha de negocio descendente y luego por identificador, paginar por cursor con hasta 200 filas por página y devolver en cada página los totales de toda la celda.
Trace: FR-REPORTING-010, NFR-PERF-006 · Priority: Must

#### Scenario: Celda filtrada por cuenta
- **CUANDO** el reporte de 2026-10 está filtrado por "Tarjeta Andina" y se abre el drill-down del gasto de 500.00 BOB
- **ENTONCES** todas las porciones listadas son de "Tarjeta Andina" y suman 500.00 BOB

#### Scenario: Ciento veinte porciones
- **CUANDO** la celda tiene 120 porciones y se piden páginas de 50
- **ENTONCES** se obtienen páginas de 50, 50 y 20 filas sin repetidos ni faltantes y las tres informan los mismos totales

### Requirement: Drill-down del flujo de caja y del historial de saldo
Desde un componente del flujo de caja el sistema DEBE (MUST) listar los movimientos de las cuentas líquidas que lo componen con su transacción, y desde un día del historial de saldo, los movimientos de la cuenta en ese día; en ambos la suma de los movimientos DEBE (MUST) ser igual a la cifra de origen.
Trace: FR-REPORTING-010 · Priority: Must

#### Scenario: Componente deuda de octubre
- **CUANDO** el componente deuda de 2026-10 informa −500.00 BOB por un pago de tarjeta y se abre su drill-down
- **ENTONCES** se lista el movimiento de −500.00 BOB de "Banco BOB" con el enlace al pago de tarjeta

#### Scenario: Día del historial de saldo
- **CUANDO** se abre el drill-down del 2026-10-10 del historial de "Banco BOB"
- **ENTONCES** se lista el movimiento de −3500.00 BOB de ese día

### Requirement: Exportación CSV de un reporte
Un miembro del workspace DEBE (MUST) poder exportar cada reporte como CSV UTF-8 con BOM, separador coma y punto decimal, con una fila por periodo (y dimensión) y moneda nativa más las filas consolidadas en la moneda de reporte, las columnas de política de conversión y de completitud, montos como texto decimal exacto y celdas de texto neutralizadas contra fórmulas; una exportación que supere 50 000 filas DEBE (MUST) rechazarse con `REPORT_EXPORT_TOO_LARGE`.
Trace: FR-REPORTING-012, NFR-SEC-015 · Priority: Must

#### Scenario: Exportar ingresos y gastos de octubre
- **CUANDO** un VIEWER exporta el reporte de ingresos y gastos de 2026-10
- **ENTONCES** obtiene un CSV con una fila BOB nativa (ingreso "12000.00", gasto "3300.00"), una fila USD nativa (gasto "50.00") y una fila consolidada en BOB (ingreso "12000.00", gasto "3800.00", ahorro "8200.00", tasa de ahorro "68.3", completo)

#### Scenario: Exportación demasiado grande
- **CUANDO** la exportación pedida tendría 50 001 filas
- **ENTONCES** se rechaza con `REPORT_EXPORT_TOO_LARGE` y no se genera ningún archivo

### Requirement: Exportación CSV de un drill-down
Un miembro del workspace DEBE (MUST) poder exportar como CSV todas las filas de un drill-down (no solo la página visible) con las mismas reglas de formato, neutralización y tope que la exportación de reportes.
Trace: FR-REPORTING-012, NFR-SEC-015 · Priority: Must

#### Scenario: Descripción con fórmula
- **CUANDO** una porción del drill-down tiene la descripción "=HYPERLINK(1)" y un monto de −200.00 BOB
- **ENTONCES** el CSV muestra la descripción como texto y no como fórmula, y el monto como "-200.00"

### Requirement: Exportaciones de reportes auditadas
Cada exportación de un reporte o de un drill-down DEBE (MUST) registrarse en la auditoría del workspace con el actor, el reporte, los filtros y la cantidad de filas, sin el contenido del archivo.
Trace: FR-REPORTING-012, FR-AUDIT-013 · Priority: Should

#### Scenario: Exportación registrada
- **CUANDO** un VIEWER exporta el reporte de gastos por categoría de 2026-10 con 12 filas
- **ENTONCES** la auditoría registra la exportación con el actor, el reporte, el rango 2026-10 y 12 filas, sin montos ni descripciones

### Requirement: Frescura y lectura condicional de los reportes
Cada reporte DEBE (MUST) informar la versión de los datos del workspace, el instante del último asiento considerado y el instante de generación, y DEBE (MUST) responder sin cuerpo cuando el cliente ya tiene la misma versión del mismo reporte con los mismos parámetros; tras registrar una transacción, la siguiente lectura del reporte DEBE (MUST) incluirla.
Trace: FR-REPORTING-007 · Priority: Must

#### Scenario: Lectura repetida sin cambios
- **CUANDO** un cliente pide dos veces el reporte de 2026-10 con los mismos parámetros sin cambios en los datos
- **ENTONCES** la segunda respuesta no repite el cuerpo e indica que no hubo cambios

#### Scenario: Lectura inmediata tras registrar
- **CUANDO** se registra un gasto de 80.00 BOB en "Supermercado" con fecha 2026-10-20 y se vuelve a pedir el reporte de 2026-10
- **ENTONCES** el gasto de "Supermercado" de 2026-10 aumenta en 80.00 BOB

### Requirement: Reportes de solo lectura para todos los miembros y aislados por workspace
Todo miembro activo del workspace (OWNER, EDITOR o VIEWER) DEBE (MUST) poder consultar y exportar los reportes; consultar un reporte NO DEBE (MUST NOT) modificar datos financieros y NO DEBE (MUST NOT) incluir movimientos, cuentas ni tasas manuales de otro workspace.
Trace: FR-REPORTING-008, NFR-SEC-003 · Priority: Must

#### Scenario: Otro workspace
- **CUANDO** "W2" tiene gastos en 2026-10 y un miembro de "W1" consulta el reporte de gastos por categoría de 2026-10
- **ENTONCES** el resultado de "W1" no incluye ningún movimiento de "W2"

#### Scenario: Usuario que no es miembro
- **CUANDO** un usuario que no es miembro de "W1" pide un reporte de "W1"
- **ENTONCES** la petición se rechaza sin revelar datos de "W1"

### Requirement: Sección de reportes en la aplicación
La aplicación DEBE (MUST) ofrecer una sección de reportes con el catálogo, una barra de filtros común (rango, agrupación, comparación, moneda de reporte, cuentas, monedas, categorías, etiquetas y contrapartes), cada reporte disponible con su gráfico y una tabla de datos equivalente, la política de conversión y las tasas usadas visibles, la variación con texto además del color, el drill-down en un panel y la exportación CSV, en español, inglés y portugués, accesible y usable en móvil.
Trace: FR-REPORTING-008, FR-REPORTING-010, FR-REPORTING-011, NFR-USAB-101, NFR-USAB-105 · Priority: Must

#### Scenario: Del gráfico a la transacción
- **CUANDO** el owner abre "Gastos por categoría" de 2026-10, toca "Supermercado" y luego una porción del panel
- **ENTONCES** ve las porciones que suman 3300.00 BOB y llega al detalle de la transacción

#### Scenario: Variación sin depender del color
- **CUANDO** el gasto subió 26.67 % contra el periodo anterior
- **ENTONCES** la vista lo indica con texto e icono además del color

### Requirement: Reconciliación de los reportes con el ledger
Las cifras de los reportes DEBEN (MUST) cuadrar con el ledger: por periodo y moneda nativa, el ingreso y el gasto DEBEN (MUST) ser iguales a los movimientos sobre las cuentas de ingreso y de gasto de esa moneda; la suma de las categorías DEBE (MUST) ser igual al gasto; el flujo de caja DEBE (MUST) cumplir saldo inicial + componentes = saldo final con los saldos contables; el historial de saldo DEBE (MUST) ser igual al saldo contable de cada día; y todo drill-down DEBE (MUST) sumar su cifra. La verificación DEBE (MUST) correr sobre ledgers generados al azar, sobre el dataset Demo y en cada nightly sobre los 60 meses del dataset grande, y fallar indicando el reporte, el periodo y la moneda de cualquier diferencia, por mínima que sea.
Trace: FR-REPORTING-008, FR-REPORTING-010, NFR-DATA-008 · Priority: Must

#### Scenario: Octubre cuadra con el ledger
- **CUANDO** en 2026-10 los movimientos sobre la cuenta de ingresos en BOB suman −12000.00 BOB y los de la cuenta de gastos en BOB suman 3300.00 BOB
- **ENTONCES** el reporte de ingresos y gastos informa en BOB nativo ingreso 12000.00 y gasto 3300.00, y las categorías de 2026-10 en BOB suman 3300.00

#### Scenario: Diferencia detectada
- **CUANDO** un reporte informara en 2026-10 un gasto en BOB de 3300.01 frente a 3300.00 del ledger
- **ENTONCES** la verificación falla indicando el reporte de ingresos y gastos, el periodo 2026-10 y la moneda BOB

### Requirement: Rendimiento de los reportes con el dataset grande
Con el dataset grande (al menos 50 000 transacciones en el workspace), cada reporte de 12 periodos DEBE (MUST) responder con p95 ≤ 800 ms y la primera página de su drill-down más grande con p95 ≤ 300 ms, medidos en cada nightly sin caché condicional; la medición NO DEBE (MUST NOT) requerir consumidores de eventos adicionales.
Trace: NFR-PERF-006 · Priority: Must

#### Scenario: Doce meses del dataset grande
- **CUANDO** el nightly pide cada reporte de los 12 meses completos más recientes del dataset grande
- **ENTONCES** el p95 de cada reporte es como máximo 800 ms

#### Scenario: Drill-down de la celda más grande
- **CUANDO** el nightly abre la primera página de 50 filas del drill-down de la categoría con más porciones de esos 12 meses
- **ENTONCES** el p95 es como máximo 300 ms

### Requirement: Métrica de duración y alerta de evolución a read models
Cada reporte DEBE (MUST) exponer su duración en una métrica por reporte de baja cardinalidad, y una alerta DEBE (MUST) recomendar introducir read models cuando el p95 de un reporte supere el 75 % de su presupuesto de latencia durante 7 días.
Trace: FR-REPORTING-007, NFR-OBS-004 · Priority: Should

#### Scenario: Reporte cerca del presupuesto
- **CUANDO** el p95 del reporte de gastos por categoría es 640 ms durante 7 días
- **ENTONCES** se dispara la alerta que recomienda un read model para ese reporte

### Requirement: Cálculo de las tendencias sin recorrer los hechos por cada celda
El reporte de tendencias mensuales DEBE (MUST) devolver exactamente la misma respuesta que su definición funcional (las mismas series en el mismo orden, con las mismas celdas, totales, montos por moneda, consolidado exacto, completitud y montos sin convertir), y su cálculo NO DEBE (MUST NOT) crecer con el producto entre la cantidad de gastos leídos del rango y la cantidad de series y periodos: cada gasto leído DEBE (MUST) asignarse a su serie y su periodo una sola vez, y la valoración de cada celda y de cada total DEBE (MUST) hacerse sobre los gastos ya acumulados por día y moneda de esa celda o serie, con la tasa del día que corresponda.
Trace: FR-REPORTING-008, NFR-PERF-006 · Priority: Should

#### Scenario: Misma respuesta que antes con gastos en varias monedas
- **CUANDO** el rango de 24 meses tiene gastos en 9 categorías de primer nivel, en BOB, USD y USDT, con 100.00 USD gastados el 2026-03-10 en "Supermercado" con tasa USD/BOB 9.80 de ese día, y un gasto de 0.00100000 BTC el 2026-04-02 sin tasa
- **ENTONCES** el reporte informa las mismas 7 series y "Otras categorías", con las mismas celdas y totales que antes del cambio
- **Y** la celda de "Supermercado" de 2026-03 incluye 980.00 BOB por esos 100.00 USD y la respuesta queda incompleta con 0.00100000 BTC sin convertir

#### Scenario: Costo lineal en los gastos leídos
- **CUANDO** se calculan las tendencias de 24 periodos con 20 000 gastos acumulados por día, categoría y moneda
- **ENTONCES** cada uno de esos 20 000 gastos se lee una cantidad acotada de veces, independiente de los 24 periodos y de las 8 series
