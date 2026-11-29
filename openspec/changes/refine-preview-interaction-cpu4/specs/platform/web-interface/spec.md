## ADDED Requirements

### Requirement: Respuesta de la vista previa del import con un procesador lento
Con 2 000 filas cargadas en la vista previa del import y el procesador ralentizado cuatro veces, la mediana de tres mediciones locales de la respuesta a la interacción de abrir una fila (decidir un posible duplicado) y de filtrar DEBE (MUST) ser de 500 ms o menos. Las mismas mejoras NO DEBEN (MUST NOT) llevar por encima de 200 ms la mediana de escritorio de ninguno de los cuatro flujos medidos (abrir una fila, filtrar, aprobar y la edición masiva), ni por encima de 500 ms la mediana con el procesador ralentizado de aprobar y de la edición masiva. El informe de la medición DEBE (MUST) mostrar el estado de cada flujo frente a esos objetivos y NO DEBE (MUST NOT) hacer fallar la suite por el valor medido.
Trace: NFR-PERF-004, NFR-USAB-006 · Priority: Could

#### Scenario: Abrir una fila con el procesador lento
- **CUANDO** con 2 000 filas cargadas en la vista previa y el procesador ralentizado cuatro veces se mide tres veces la respuesta al decidir un posible duplicado
- **ENTONCES** la mediana es de 500 ms o menos

#### Scenario: Filtrar con el procesador lento
- **CUANDO** con 2 000 filas cargadas en la vista previa y el procesador ralentizado cuatro veces se mide tres veces la respuesta al filtrar las filas nuevas
- **ENTONCES** la mediana es de 500 ms o menos

#### Scenario: Sin regresión en los demás flujos
- **CUANDO** termina la medición de los cuatro flujos en escritorio y con el procesador ralentizado
- **ENTONCES** ninguna mediana de escritorio supera 200 ms y las de aprobar y de la edición masiva con el procesador ralentizado no superan 500 ms
- **Y** el informe muestra cada flujo con su estado frente a esos objetivos y la suite no falla por el valor

### Requirement: Resultado correcto con la actualización diferida de la vista previa
Las mejoras de la respuesta de la vista previa del import NO DEBEN (MUST NOT) cambiar su resultado. Decidir varias filas seguidas DEBE (MUST) registrar y mostrar la decisión de cada una, y el foco DEBE (MUST) quedar en el control usado. Al filtrar, el control del filtro DEBE (MUST) mostrarse activo enseguida y la lista DEBE (MUST) pasar entera del resultado anterior al nuevo, sin mostrar nunca una mezcla de los dos.
Trace: NFR-USAB-006, NFR-USAB-102, FR-IMPORTS-002 · Priority: Could

#### Scenario: Decidir tres posibles duplicados seguidos
- **CUANDO** con 2 000 filas cargadas el OWNER decide, uno tras otro y sin esperar, los tres primeros posibles duplicados de la vista previa
- **ENTONCES** las tres filas muestran su decisión
- **Y** el foco queda en el control de la tercera fila

#### Scenario: Filtrar las filas nuevas
- **CUANDO** con 2 000 filas cargadas el OWNER aplica el filtro de las filas nuevas
- **ENTONCES** el filtro se muestra activo y la lista muestra solo filas nuevas, las mismas que antes de este cambio
- **Y** en ningún momento la lista muestra a la vez filas del resultado anterior y del nuevo
