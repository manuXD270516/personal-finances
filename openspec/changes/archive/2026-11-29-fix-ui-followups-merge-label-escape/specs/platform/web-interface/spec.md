## ADDED Requirements

### Requirement: Menú de la cuenta que se cierra con Escape en todos los navegadores
Con el menú de la cuenta abierto, Escape DEBE (MUST) cerrarlo y devolver el foco a su botón aunque el foco no esté dentro del menú, como ocurre al abrirlo con un clic en los navegadores que no dan el foco a un botón al hacer clic (Safari y demás navegadores con WebKit). El comportamiento con el teclado y el cierre con un clic fuera del menú NO DEBEN (MUST NOT) cambiar. La prueba en WebKit NO DEBE (MUST NOT) mover el foco a mano para obtener este resultado.
Trace: NFR-USAB-102, NFR-USAB-005 · Priority: Should

#### Scenario: Menú abierto con el ratón en WebKit
- **CUANDO** en un navegador con WebKit el OWNER abre el menú de la cuenta con un clic y pulsa Escape sin mover el foco
- **ENTONCES** el menú se cierra
- **Y** el foco queda en el botón del menú de la cuenta
