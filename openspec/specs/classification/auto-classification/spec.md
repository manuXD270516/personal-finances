# classification/auto-classification Specification

## Purpose
Clasificación automática de transacciones: sugerencias de categoría a partir del historial que el usuario ya clasificó (evidencia). Fija el costo acotado de leer esa evidencia, de modo que la consulta del alta manual y la vista previa de un import de 5 000 filas se mantengan dentro de sus presupuestos aunque el workspace sea recién creado y sus estadísticas de PostgreSQL estén vacías.

## Requirements

### Requirement: Lectura de la evidencia con costo acotado
La lectura de la evidencia de las sugerencias de categoría (transacciones clasificadas por el usuario con un único split vigente) DEBE (MUST) tener un costo lineal en la evidencia leída aunque el workspace sea recién creado y sus estadísticas de PostgreSQL estén vacías, y DEBE (MUST) devolver la misma evidencia que antes, sin empeorar el plan cuando las estadísticas están al día: una transacción con más de un split vigente NO DEBE (MUST NOT) contar como historial.
Trace: FR-CLASSIFICATION-014, NFR-PERF-007 · Priority: Should

#### Scenario: Una transacción con varios splits no cuenta como historial
- **CUANDO** un workspace tiene 3 gastos "KFC CENTRO" de un solo split en "Restaurantes" y 5 gastos "KFC CENTRO" repartidos en dos splits en "Supermercado"
- **ENTONCES** la sugerencia para "KFC CENTRO" es "Restaurantes" con apoyo 3, 3 coincidencias y confianza 1.0000

#### Scenario: La evidencia se lee sin Nested Loop cuadrático con estadísticas viejas y sin empeorar con las frescas
- **CUANDO** se lee la evidencia de un workspace recién creado y sin ANALYZE, y la de un workspace con estadísticas frescas
- **ENTONCES** el plan del workspace nuevo no usa un `Nested Loop` y el del analizado es comparable al plan por omisión
