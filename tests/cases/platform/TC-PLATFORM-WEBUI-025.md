---
id: TC-PLATFORM-WEBUI-025
title: "En WebKit el menú de la cuenta abierto con el ratón se cierra con Escape"
spec: platform/web-interface
related_specs: []
requirement: "Menú de la cuenta que se cierra con Escape en todos los navegadores"
scenario: "Menú abierto con el ratón en WebKit"
requirement_status: confirmed
fr: []
nfr: ["NFR-USAB-102", "NFR-USAB-005"]
invariants: []
priority: medium
type: e2e
level: e2e
automation_status: automated
automated_tests:
  - apps/web/src/ui/AppFrame.test.ts
  - tests/e2e/specs/app-shell.spec.ts
status: automated
regression_suite: false
phase: 9
tags: ["webkit", "keyboard", "app-shell"]
error_code: null
preconditions:
  - "OWNER con sesión en el proyecto webkit de la suite E2E"
input: {}
steps:
  - "el OWNER abre el menú de la cuenta con un clic"
  - "pulsa Escape sin mover el foco"
expected_result:
  - "el menú se cierra (aria-expanded = false)"
  - "el foco queda en el botón del menú de la cuenta"
  - "el test no llama a focus() sobre el botón antes de Escape"
created: 2026-11-29
updated: 2026-11-29
---

# TC-PLATFORM-WEBUI-025 — En WebKit el menú de la cuenta abierto con el ratón se cierra con Escape

## Intención

Verifica el requirement «Menú de la cuenta que se cierra con Escape en todos los navegadores» del change `fix-ui-followups-merge-label-escape`.

## Escenario

```gherkin
Dado OWNER con sesión en el proyecto webkit de la suite E2E
Cuando el OWNER abre el menú de la cuenta con un clic
  Y pulsa Escape sin mover el foco
Entonces el menú se cierra (aria-expanded = false)
  Y el foco queda en el botón del menú de la cuenta
  Y el test no llama a focus() sobre el botón antes de Escape
```

## Notas

- Change `fix-ui-followups-merge-label-escape` (D533, docs/86; hallazgo del change 86). El mismo test corre también en Chromium.
- El change 80 (menú con `popover`, tarea 5.7) debe mantener este TC en verde.
