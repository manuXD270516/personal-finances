## ADDED Requirements

### Requirement: Resultado de la corrida decidido por las series principales
Si la corrida resulta completada, sin datos suficientes o fallida DEBE (MUST) decidirse solo con las series principales: gasto total, ingreso total, grupos, categorías y «Otras categorías». Las series del gasto variable líquido por moneda NO DEBEN (MUST NOT) decidir el resultado ni contarse como publicadas, con datos insuficientes o inválidas. Si ninguna serie principal tiene datos suficientes, la corrida DEBE (MUST) terminar como sin datos suficientes, sin motivo de falla y sin enviar ninguna serie al servicio de pronósticos, aunque alguna serie líquida tenga datos suficientes. Solo si se enviaron series principales y ninguna volvió válida, la corrida DEBE (MUST) terminar fallida con el motivo de salida inválida.
Trace: FR-FORECAST-002, FR-FORECAST-005 · Priority: Must

#### Scenario: Sin registros en los dos últimos periodos terminados
- **CUANDO** el workspace tiene transacciones de 2026-03 a 2026-08, ninguna en 2026-09 ni en 2026-10, la corrida "R2" completada el 2026-10-20 es la vigente y la corrida "R3" se ejecuta el 2026-11-02
- **ENTONCES** "R3" termina sin datos suficientes, sin motivo de falla, con 0 series publicadas, 2 con datos insuficientes (gasto total e ingreso total) y 0 inválidas
- **Y** no se envía ninguna petición al servicio de pronósticos
- **Y** "R2" sigue siendo el pronóstico vigente

#### Scenario: Solo el gasto variable líquido con datos
- **CUANDO** en la corrida "R4" ninguna serie principal tiene datos suficientes y la serie del gasto variable líquido en BOB tiene 4 periodos con 1152.00 BOB en 2026-10
- **ENTONCES** "R4" termina sin datos suficientes, sin motivo de falla y sin enviar ninguna serie al servicio
- **Y** la serie líquida en BOB no se cuenta entre las series de la corrida

#### Scenario: Series principales enviadas y ninguna válida
- **CUANDO** la corrida "R5" envía el gasto total con 8 periodos y la serie líquida en BOB, y el servicio devuelve para el gasto total de 2026-11 un valor esperado de 900.00 BOB con intervalo del 80 % de 950.00 BOB a 1100.00 BOB y una serie líquida válida
- **ENTONCES** "R5" termina fallida con el motivo de salida inválida

### Requirement: Huecos en el gasto variable líquido
La serie del gasto variable líquido de cada moneda DEBE (MUST) seguir la misma regla de huecos que las series principales: con más de un periodo consecutivo sin ninguna transacción en el workspace, su historia DEBE (MUST) empezar en el periodo siguiente al último de esos periodos y la serie DEBE (MUST) llevar el motivo de historia recortada por huecos. Si el tramo de periodos vacíos llega hasta el último periodo terminado, la serie NO DEBE (MUST NOT) tener historia y DEBE (MUST) quedar con datos insuficientes.
Trace: FR-FORECAST-005, FR-FORECAST-008 · Priority: Should

#### Scenario: Dos periodos sin registros en medio de la historia
- **CUANDO** el workspace tiene transacciones de 2025-11 a 2026-02, ninguna en 2026-03 ni en 2026-04, y de nuevo de 2026-05 a 2026-10, con 1152.00 BOB de gasto variable líquido en 2026-10
- **ENTONCES** la historia del gasto variable líquido en BOB empieza en 2026-05 con 6 periodos y termina con 1152.00 BOB en 2026-10
- **Y** la serie lleva el motivo de historia recortada por huecos

#### Scenario: Dos periodos sin registros al final
- **CUANDO** el workspace tiene transacciones de 2026-03 a 2026-08 pagadas desde cuentas líquidas en BOB y ninguna en 2026-09 ni en 2026-10
- **ENTONCES** la serie del gasto variable líquido en BOB no tiene historia y queda con datos insuficientes, con el motivo de historia recortada por huecos

### Requirement: Corrida sin datos suficientes informada sin error
Una corrida que termina sin datos suficientes DEBE (MUST) dejar su operación como exitosa, registrar en su recorrido el paso de en curso a sin datos suficientes y NO DEBE (MUST NOT) publicar el hecho de pronóstico generado. La consulta del pronóstico NO DEBE (MUST NOT) marcar el pronóstico vigente como no actualizado por esa corrida, y la vista DEBE (MUST) mostrar la última corrida como sin datos suficientes, sin ningún motivo de falla.
Trace: FR-FORECAST-005, FR-FORECAST-006 · Priority: Must

#### Scenario: Operación y recorrido de la corrida sin datos
- **CUANDO** la corrida "R3" termina sin datos suficientes el 2026-11-02
- **ENTONCES** la operación de "R3" termina exitosa al 100 %
- **Y** el recorrido de "R3" muestra el paso de en curso a sin datos suficientes
- **Y** no se publica ningún hecho de pronóstico generado de "R3"

#### Scenario: Vista sin pronóstico anterior
- **CUANDO** "R3" es la primera corrida del workspace y terminó sin datos suficientes
- **ENTONCES** la vista indica que todavía no hay un pronóstico y que la última corrida terminó sin datos suficientes
- **Y** no muestra ningún motivo de falla

#### Scenario: Vista con el pronóstico vigente
- **CUANDO** "R2", completada el 2026-10-20, es el pronóstico vigente y la corrida posterior "R3" terminó sin datos suficientes
- **ENTONCES** la vista muestra el pronóstico de "R2" sin la marca de que no pudo actualizarse
- **Y** informa que la última corrida terminó sin datos suficientes, sin motivo de falla
