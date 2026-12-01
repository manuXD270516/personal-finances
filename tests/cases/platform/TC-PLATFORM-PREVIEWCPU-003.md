---
id: TC-PLATFORM-PREVIEWCPU-003
title: "Sin regresión de los cuatro flujos en escritorio ni de aprobar y la edición masiva con la CPU ×4"
spec: platform/web-interface
related_specs: []
requirement: "Respuesta de la vista previa del import con un procesador lento"
scenario: "Sin regresión en los demás flujos"
requirement_status: confirmed
fr: []
nfr: ["NFR-PERF-004", "NFR-USAB-006"]
invariants: []
priority: medium
type: e2e
level: performance
automation_status: automated
automated_tests:
  - tests/e2e/specs/inp.spec.ts
  - tests/e2e/src/inp.test.ts
status: automated
regression_suite: false
phase: 9
tags: ["inp", "performance", "imports"]
error_code: null
preconditions:
  - "medición de los cuatro flujos con 2 000 filas en escritorio y con el procesador ralentizado cuatro veces"
input: {}
steps:
  - "termina la medición"
expected_result:
  - "ninguna mediana de escritorio supera 200 ms"
  - "las medianas de aprobar y de la edición masiva con el procesador ralentizado no superan 500 ms"
  - "el informe muestra el estado de cada flujo frente a esos objetivos y la suite no falla por el valor"
created: 2026-11-29
updated: 2026-11-29
---

# TC-PLATFORM-PREVIEWCPU-003 — Sin regresión de los cuatro flujos en escritorio ni de aprobar y la edición masiva con la CPU ×4

## Intención

Verifica el requirement «Respuesta de la vista previa del import con un procesador lento» del change `refine-preview-interaction-cpu4`.

## Escenario

```gherkin
Dado medición de los cuatro flujos con 2 000 filas en escritorio y con el procesador ralentizado cuatro veces
Cuando termina la medición
Entonces ninguna mediana de escritorio supera 200 ms
  Y las medianas de aprobar y de la edición masiva con el procesador ralentizado no superan 500 ms
  Y el informe muestra el estado de cada flujo frente a esos objetivos y la suite no falla por el valor
```

## Notas

- Change `refine-preview-interaction-cpu4` (D524, docs/86; pregunta 8 de docs/85). Lo implementa el agente `frontend` (D512). Datos ficticios; ningún dato real del owner.
- Medición local e informativa (proyecto `inp`, fuera del job de PR): el valor no hace fallar la suite; la tarea 6.1 anota las medianas.
