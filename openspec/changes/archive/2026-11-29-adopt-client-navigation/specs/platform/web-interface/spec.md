## ADDED Requirements

### Requirement: Medición de la navegación entre secciones
La suite DEBE (MUST) medir, de forma informativa, el tiempo entre el clic en un enlace de la navegación y la aparición del contenido propio de la sección de destino, y la mayor pintura de contenido de esa sección, para al menos Inicio, Transacciones, Presupuestos, Reportes y el detalle de una transacción. Cada medición DEBE (MUST) tomarse en un perfil de escritorio y en uno de teléfono modesto (red rápida 4G emulada y procesador ralentizado cuatro veces), como mediana de tres corridas, y compararse con el objetivo de 2.5 s de NFR-PERF-004. La medición NO DEBE (MUST NOT) hacer fallar la suite.
Trace: NFR-PERF-004, NFR-USAB-006 · Priority: Should

#### Scenario: Informe de la navegación
- **CUANDO** termina la medición de la navegación desde Inicio hacia Transacciones, Presupuestos, Reportes y el detalle de un gasto de 45.00 BOB
- **ENTONCES** el informe muestra para cada destino el tiempo hasta el contenido propio y la mayor pintura de contenido en ms, en los dos perfiles, con su estado frente a 2.5 s
- **Y** la suite no falla aunque un valor supere 2.5 s

#### Scenario: Perfil de teléfono modesto
- **CUANDO** se mide la navegación de Inicio a Transacciones con red rápida 4G emulada y el procesador ralentizado cuatro veces
- **ENTONCES** el informe registra la mediana de tres corridas para ese perfil
