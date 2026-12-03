---
id: TC-CLASSIFICATION-AUTO-027
title: "Una transacción con varios splits vigentes no cuenta como historial de sugerencias"
spec: classification/auto-classification
related_specs: []
requirement: "Lectura de la evidencia con costo acotado"
scenario: "Una transacción con varios splits no cuenta como historial"
requirement_status: provisional
fr: ["FR-CLASSIFICATION-014"]
nfr: ["NFR-PERF-007"]
invariants: []
priority: medium
type: integration
level: api
automation_status: automated
automated_tests:
  - apps/api/test/api/category-suggestions.api.test.ts
status: automated
regression_suite: false
phase: 9
tags: ["category-suggestions","perf"]
error_code: null
preconditions:
  - "Workspace \"W1 Personal Demo\" con moneda de reporte BOB, TZ America/La_Paz y las sugerencias de categoría habilitadas"
  - "FixedClock en la fecha del escenario (TZ America/La_Paz); datos ficticios; historial clasificado por el usuario (origen manual)"
input: {}
steps:
  - "3 gastos \"KFC CENTRO\" de un solo split en \"Restaurantes\" y 5 gastos \"KFC CENTRO\" repartidos en dos splits en \"Supermercado\""
  - "se consulta la sugerencia para \"KFC CENTRO\""
expected_result:
  - "se sugiere \"Restaurantes\" con apoyo 3, 3 coincidencias y confianza 1.0000"
created: 2026-12-02
updated: 2026-12-02
---

# TC-CLASSIFICATION-AUTO-027 — Una transacción con varios splits vigentes no cuenta como historial de sugerencias

## Intención

Verifica el scenario "Una transacción con varios splits no cuenta como historial" del requirement "Lectura de la evidencia con costo acotado" de `classification/auto-classification` (FR-CLASSIFICATION-014). Es el test de equivalencia de la reescritura de `listEvidence` de `fix-category-suggestions-perf`.

## Escenario

```gherkin
Dado Workspace "W1 Personal Demo" con moneda de reporte BOB, TZ America/La_Paz y las sugerencias de categoría habilitadas
Cuando 3 gastos "KFC CENTRO" de un solo split en "Restaurantes" y 5 gastos "KFC CENTRO" repartidos en dos splits en "Supermercado"
Y se consulta la sugerencia para "KFC CENTRO"
Entonces se sugiere "Restaurantes" con apoyo 3, 3 coincidencias y confianza 1.0000
```

## Notas

- Change `fix-category-suggestions-perf`. Datos ficticios; montos como strings decimales.
