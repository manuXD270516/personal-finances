---
id: TC-PLATFORM-PREVIEWCPU-005
title: "El filtro de filas nuevas se activa enseguida y la lista no mezcla resultados"
spec: platform/web-interface
related_specs: ["imports/import-pipeline"]
requirement: "Resultado correcto con la actualización diferida de la vista previa"
scenario: "Filtrar las filas nuevas"
requirement_status: confirmed
fr: ["FR-IMPORTS-002"]
nfr: ["NFR-USAB-006", "NFR-USAB-102"]
invariants: []
priority: high
type: e2e
level: e2e
automation_status: automated
automated_tests:
  - tests/e2e/specs/import-preview-cpu.spec.ts
status: automated
regression_suite: false
phase: 9
tags: ["imports", "preview", "regression"]
error_code: null
preconditions:
  - "un import en vista previa con 2 000 filas sintéticas, con filas nuevas y posibles duplicados"
input: {}
steps:
  - "el OWNER aplica el filtro de las filas nuevas"
expected_result:
  - "el control del filtro queda activo (aria-pressed) antes de que llegue la respuesta"
  - "la lista muestra solo filas nuevas, las mismas que antes del cambio"
  - "en ningún momento la lista contiene a la vez filas del resultado anterior y del nuevo"
created: 2026-11-29
updated: 2026-11-29
---

# TC-PLATFORM-PREVIEWCPU-005 — El filtro de filas nuevas se activa enseguida y la lista no mezcla resultados

## Intención

Verifica el requirement «Resultado correcto con la actualización diferida de la vista previa» del change `refine-preview-interaction-cpu4`.

## Escenario

```gherkin
Dado un import en vista previa con 2 000 filas sintéticas, con filas nuevas y posibles duplicados
Cuando el OWNER aplica el filtro de las filas nuevas
Entonces el control del filtro queda activo (aria-pressed) antes de que llegue la respuesta
  Y la lista muestra solo filas nuevas, las mismas que antes del cambio
  Y en ningún momento la lista contiene a la vez filas del resultado anterior y del nuevo
```

## Notas

- Change `refine-preview-interaction-cpu4` (D524, docs/86). Lo implementa el agente `frontend` (D512). Datos ficticios; ningún dato real del owner.
- La parte de «nunca una mezcla» se prueba en componentes con una respuesta simulada que tarda (tarea 5.1).
