## ADDED Requirements

### Requirement: Lectura agregada de porciones estable ante las estadísticas del planificador
La lectura agregada de las porciones vigentes de un rango de fechas (la que alimenta el gastado de los presupuestos, el Home y los reportes) DEBE (MUST) devolver exactamente el mismo resultado con cualquier plan de ejecución, y su costo NO DEBE (MUST NOT) crecer con el producto de la cantidad de porciones por la cantidad de transacciones del rango, incluso cuando las estadísticas de la base de datos no conocen todavía al workspace (workspace creado o cargado después del último análisis de las tablas). La unión de porciones y transacciones DEBE (MUST) resolverse sin comparar cada porción contra cada transacción del rango.
Trace: FR-REPORTING-020, NFR-PERF-004 · Priority: Should

#### Scenario: Workspace nuevo con estadísticas desactualizadas
- **CUANDO** un workspace con 3 000 gastos en el mes se crea después del último análisis de las tablas de transacciones y porciones, y otro workspace de 3 000 gastos ya figura en las estadísticas
- **ENTONCES** la lectura agregada del mes devuelve una fila por (fecha, naturaleza, categoría y moneda) con la suma exacta de los gastos del workspace
- **Y** el plan ejecutado no contiene uniones por bucle anidado ni comparaciones descartadas por filtro de unión

#### Scenario: La configuración del planificador no se filtra a otras sentencias
- **CUANDO** una unidad de trabajo ejecuta la lectura agregada y luego otra sentencia
- **ENTONCES** la otra sentencia se planifica con la configuración habitual de la base de datos
