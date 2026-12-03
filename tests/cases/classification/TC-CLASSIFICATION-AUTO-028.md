---
id: TC-CLASSIFICATION-AUTO-028
title: "La lectura de evidencia no depende de las estadísticas del planificador"
spec: classification/auto-classification
related_specs: []
requirement: "Lectura de la evidencia con costo acotado"
scenario: "La evidencia se lee sin Nested Loop cuadrático con estadísticas viejas y sin empeorar con las frescas"
requirement_status: provisional
fr: ["FR-CLASSIFICATION-014"]
nfr: ["NFR-PERF-007"]
invariants: []
priority: medium
type: integration
level: database-integration
automation_status: automated
automated_tests:
  - packages/contexts/transactions/test/integration/pg-rule-evidence-stale-stats.int.test.ts
status: automated
regression_suite: false
phase: 9
tags: ["category-suggestions","rules","perf"]
error_code: null
input: {}
preconditions:
  - "Dos workspaces en la misma base: uno de 3 000 gastos ya analizado y otro de 3 000 gastos creado después, sin ANALYZE (autovacuum apagado en las dos tablas)"
  - "Gastos clasificados a mano, un solo split, con categorías reales del workspace; datos ficticios"
steps:
  - "EXPLAIN ANALYZE de la sentencia de evidencia del workspace nuevo, con y sin la guarda `withHashJoins`"
  - "EXPLAIN ANALYZE del workspace analizado, con y sin la guarda"
  - "se lee la evidencia con `listEvidence`"
expected_result:
  - "sin la guarda, el workspace nuevo recibe un Nested Loop con Join Filter cuadrático (escenario; se omite si el planificador del entorno no lo reproduce)"
  - "con la guarda no hay Nested Loop y el Join Filter descarta una cantidad lineal de filas"
  - "con estadísticas frescas el plan con la guarda es comparable al de por omisión"
  - "listEvidence devuelve las 3 000 filas, respeta el tope (truncated) y deja enable_nestloop en su valor por omisión"
created: 2026-12-03
updated: 2026-12-03
---

# TC-CLASSIFICATION-AUTO-028 — La lectura de evidencia no depende de las estadísticas del planificador

## Intención

Verifica el scenario "La evidencia se lee sin Nested Loop cuadrático con estadísticas viejas y sin empeorar con las frescas" del requirement "Lectura de la evidencia con costo acotado" de `classification/auto-classification` (FR-CLASSIFICATION-014, NFR-PERF-007). Protege la reescritura de `fix-rule-suggestions-perf`: la unión plana con `NOT EXISTS` ejecutada con `withHashJoins`.

## Escenario

```gherkin
Dado un workspace de 3 000 gastos ya analizado y otro de 3 000 gastos creado después, sin ANALYZE
Cuando se lee la evidencia de clasificación manual de cada uno
Entonces el workspace nuevo no usa un Nested Loop con la guarda y el analizado tiene un plan comparable al de por omisión
Y la configuración enable_nestloop vuelve a su valor por omisión
```

## Notas

- Change `fix-category-suggestions-perf` (seguimiento de #332, que midió 1 334 ms contra 217 ms en el nightly 47002039377). Datos ficticios; montos como strings decimales.
