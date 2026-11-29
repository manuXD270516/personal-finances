---
id: TC-PLATFORM-PREVIEWCPU-001
title: "Abrir una fila de la vista previa con la CPU ×4 en 500 ms o menos"
spec: platform/web-interface
related_specs: []
requirement: "Respuesta de la vista previa del import con un procesador lento"
scenario: "Abrir una fila con el procesador lento"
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
status: automated
regression_suite: false
phase: 9
tags: ["inp", "performance", "imports"]
error_code: null
preconditions:
  - "un usuario nuevo con un extracto sintético de 2 000 filas en la vista previa y el procesador ralentizado cuatro veces"
input: {}
steps:
  - "se mide tres veces la respuesta al decidir un posible duplicado"
expected_result:
  - "la mediana es de 500 ms o menos (hoy 736 ms)"
created: 2026-11-29
updated: 2026-11-29
---

# TC-PLATFORM-PREVIEWCPU-001 — Abrir una fila de la vista previa con la CPU ×4 en 500 ms o menos

## Intención

Verifica el requirement «Respuesta de la vista previa del import con un procesador lento» del change `refine-preview-interaction-cpu4`.

## Escenario

```gherkin
Dado un usuario nuevo con un extracto sintético de 2 000 filas en la vista previa y el procesador ralentizado cuatro veces
Cuando se mide tres veces la respuesta al decidir un posible duplicado
Entonces la mediana es de 500 ms o menos (hoy 736 ms)
```

## Notas

- Change `refine-preview-interaction-cpu4` (D524, docs/86; pregunta 8 de docs/85). Lo implementa el agente `frontend` (D512). Datos ficticios; ningún dato real del owner.
- Medición local e informativa (proyecto `inp`, fuera del job de PR): el valor no hace fallar la suite; la tarea 6.1 anota las medianas.
