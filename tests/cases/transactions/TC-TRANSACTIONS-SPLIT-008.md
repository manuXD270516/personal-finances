---
id: TC-TRANSACTIONS-SPLIT-008
title: "La lectura agregada de porciones no usa uniones por bucle con estadísticas desactualizadas y devuelve las mismas sumas"
spec: transactions/splits
related_specs: ["reporting/predictive-insights", "planning/budgets"]
requirement: "Lectura agregada de porciones estable ante las estadísticas del planificador"
scenario: "Workspace nuevo con estadísticas desactualizadas"
requirement_status: provisional
fr: [FR-REPORTING-020]
nfr: [NFR-PERF-004]
invariants: []
priority: medium
type: integration
level: database-integration
automation_status: automated
automated_tests:
  - packages/contexts/transactions/test/integration/pg-nominal-flows-stale-stats.int.test.ts
status: automated
regression_suite: true
phase: 9
tags: [perf, planner, statistics, budget-risk, fix-budget-risk-perf]
error_code: null
preconditions:
  - PostgreSQL 18 vía Testcontainers con todas las migraciones aplicadas
  - "Autovacuum apagado en txn.transaction y txn.transaction_split durante la prueba (se restablece al terminar)"
  - "Workspace A con 3 000 gastos de noviembre de 2026 en 30 categorías, analizado (ANALYZE) antes de crear el workspace B"
  - "Workspace B con 3 000 gastos ficticios de 5.00 a 11.00 BOB en noviembre de 2026, sin ANALYZE posterior"
input:
  range: { dateFrom: "2026-11-01", dateTo: "2026-11-30" }
steps:
  - "EXPLAIN (ANALYZE, FORMAT JSON) de la sentencia de summarizeNominalFlows de B sin la guarda: el planificador estima 1 fila y elige Nested Loop con Join Filter"
  - "El mismo EXPLAIN con la guarda (withHashJoins)"
  - "summarizeNominalFlows de B comparado con la suma por (fecha, categoría) de lo insertado"
  - "SELECT current_setting('enable_nestloop') dentro de la guarda y después de ella"
expected_result:
  - "Sin guarda: Nested Loop con Join Filter y más de 100 000 filas descartadas (documenta el escenario)"
  - "Con guarda: ningún Nested Loop y 0 filas descartadas por Join Filter"
  - "Las sumas por (fecha, categoría) son exactamente las insertadas, ordenadas por fecha"
  - "enable_nestloop vale off dentro de la guarda y on después"
created: 2026-12-02
updated: 2026-12-02
---

# TC-TRANSACTIONS-SPLIT-008 — Lectura agregada de porciones estable ante estadísticas desactualizadas

## Intención

El benchmark nocturno de `getBudgetRisk` y del resumen del Home (TC-REPORTING-INSIGHT-017) midió 1,1 a 1,9 s y 3,2 a 5,6 s por una sola sentencia: la de `summarizeNominalFlows`. En un workspace creado después del último análisis de las tablas, el planificador estima 1 fila por lado y une por bucle anidado con `Join Filter` (4,5 millones de comparaciones para 3 000 gastos). Este caso fija que la sentencia no depende de las estadísticas y que su resultado no cambia.

## Escenario

```gherkin
Dado un workspace analizado y otro con 3 000 gastos creado después, sin análisis
Cuando se planifica y se ejecuta la lectura agregada del mes del workspace nuevo
Entonces el plan no tiene uniones por bucle anidado ni comparaciones descartadas por filtro de unión
  Y las sumas por fecha y categoría son exactamente las insertadas
```

## Notas

- Datos ficticios; montos como strings decimales; ningún dato real del owner.
- Change `fix-budget-risk-perf`. La rama de planes depende de PostgreSQL 18; el primer test del archivo documenta el plan sin la guarda para que la prueba falle si el escenario deja de reproducirse.
