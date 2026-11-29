## ADDED Requirements

### Requirement: Nombre de la otra parte en el recorrido de una fusión
La transición de fusión del recorrido de una categoría o contraparte origen DEBE (MUST) registrar el nombre de la destino tal como era en el momento de la fusión, y la anotación de fusión del recorrido de la destino DEBE (MUST) registrar el nombre de la origen en ese momento. El recorrido DEBE (MUST) mostrar ese nombre junto a la fusión. Renombrar después la destino o la origen NO DEBE (MUST NOT) cambiar el nombre registrado. Un recorrido de una fusión registrada sin nombre DEBE (MUST) seguir leyéndose y mostrándose como antes de este cambio.
Trace: FR-AUDIT-009, FR-AUDIT-010, FR-CLASSIFICATION-007, FR-CLASSIFICATION-013 · Priority: Could

#### Scenario: Nombres en los dos recorridos
- **CUANDO** el EDITOR fusiona la categoría de gasto "Super" en "Supermercado" con 3 porciones reasignadas y consulta los dos recorridos
- **ENTONCES** la fusión en el recorrido de "Super" muestra la destino "Supermercado"
- **Y** la anotación de fusión en el recorrido de "Supermercado" muestra la origen "Super" y 3 porciones reasignadas

#### Scenario: Renombrar la destino después de la fusión
- **CUANDO** después de fusionar "Super" en "Supermercado" el EDITOR renombra "Supermercado" a "Super y almacén" y consulta el recorrido de "Super"
- **ENTONCES** la fusión sigue mostrando la destino "Supermercado"

#### Scenario: Fusión registrada sin nombre
- **CUANDO** el usuario consulta el recorrido de una contraparte fusionada antes de este cambio, cuya fusión no tiene nombre registrado
- **ENTONCES** el recorrido se muestra como antes, con la transición de fusión y sin error
