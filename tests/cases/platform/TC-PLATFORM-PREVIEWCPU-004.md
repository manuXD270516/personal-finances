---
id: TC-PLATFORM-PREVIEWCPU-004
title: "Decidir tres posibles duplicados seguidos registra las tres decisiones"
spec: platform/web-interface
related_specs: ["imports/import-pipeline"]
requirement: "Resultado correcto con la actualización diferida de la vista previa"
scenario: "Decidir tres posibles duplicados seguidos"
requirement_status: confirmed
fr: ["FR-IMPORTS-002"]
nfr: ["NFR-USAB-006", "NFR-USAB-102"]
invariants: []
priority: high
type: e2e
level: e2e
automation_status: automated
automated_tests:
  - apps/web/src/ui/imports/preview-rows.test.tsx
  - tests/e2e/specs/import-preview-cpu.spec.ts
status: automated
regression_suite: false
phase: 9
tags: ["imports", "preview", "regression"]
error_code: null
preconditions:
  - "un import en vista previa con 2 000 filas sintéticas, con al menos tres posibles duplicados"
input: {}
steps:
  - "el OWNER decide, uno tras otro y sin esperar, los tres primeros posibles duplicados"
expected_result:
  - "las tres filas muestran su decisión"
  - "el foco queda en el control de la tercera fila"
  - "un test de componentes confirma que decidir una fila no vuelve a dibujar las demás"
created: 2026-11-29
updated: 2026-11-29
---

# TC-PLATFORM-PREVIEWCPU-004 — Decidir tres posibles duplicados seguidos registra las tres decisiones

## Intención

Verifica el requirement «Resultado correcto con la actualización diferida de la vista previa» del change `refine-preview-interaction-cpu4`.

## Escenario

```gherkin
Dado un import en vista previa con 2 000 filas sintéticas, con al menos tres posibles duplicados
Cuando el OWNER decide, uno tras otro y sin esperar, los tres primeros posibles duplicados
Entonces las tres filas muestran su decisión
  Y el foco queda en el control de la tercera fila
  Y un test de componentes confirma que decidir una fila no vuelve a dibujar las demás
```

## Notas

- Change `refine-preview-interaction-cpu4` (D524, docs/86). Lo implementa el agente `frontend` (D512). Datos ficticios; ningún dato real del owner.
