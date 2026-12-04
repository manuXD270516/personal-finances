# 28 — UI/UX & Design System

> **Estado:** As-built (actualizado el 2026-11-25, change `refine-web-accessibility-foundations`; D505, D506, D508) · **Fecha:** 2026-10-01 · **Relacionado:** [ARCHITECTURE.md](ARCHITECTURE.md) (§1, §4, §5 ADR-0019, §8, §12), [01-functional-requirements.md](01-functional-requirements.md), [13-import-architecture.md](13-import-architecture.md), [14-reporting.md](14-reporting.md), [15-ml-architecture.md](15-ml-architecture.md), [27-ai-assistant-roadmap.md](27-ai-assistant-roadmap.md), ADR-0019 (Frontend: Next.js + BFF)
>
> **Stack UI (as-built, D506):** Next.js (App Router) + TypeScript + **CSS propio** (hoja `apps/web/app/globals.css` con tokens `--pf-*` y estilos base en `:where()`; sin Tailwind ni shadcn/ui) + **gráficos SVG propios** (sin ECharts) + fuentes del sistema (D505). Los nombres de componentes y tokens de este documento son semánticos: donde dice Tailwind, shadcn/ui o ECharts se lee «CSS propio con tokens» y «SVG propio». Idioma: **español** primero (`es-BO`); i18n preparado para inglés (`en`) y portugués (`pt-BR`). NFR: `NFR-USAB-*`.

---

## 1. Principios de experiencia

1. **Registrar en segundos**: el quick add es la acción más frecuente; ≤ 3 interacciones para un gasto típico en móvil.
2. **El ledger es invisible**: el usuario ve *gasto, ingreso, transferencia, conversión*; nunca débitos/créditos ni cuentas de sistema (`EQUITY:FX_TRADING`…). Excepción: vista "Detalle contable" plegada para usuarios avanzados.
3. **Números honestos**: siempre con moneda, signo y fuente; los consolidados indican tasa y fecha; los pronósticos son rangos.
4. **Nunca solo color**: estado financiero = icono + signo + etiqueta + color (WCAG 1.4.1).
5. **Revisión antes de efectos masivos**: imports, bulk edit, cierres de mes y acciones del asistente pasan por preview y confirmación.
6. **Errores accionables**: mensajes de dominio (`PERIOD_CLOSED`) traducidos a texto y acción ("El periodo de agosto está cerrado. ¿Registrar en septiembre o reabrir agosto?").

## 2. Navegación y arquitectura de información

### 2.1 Navegación principal

| Sección | Ruta | Contenido | Fase |
|---|---|---|---|
| **Inicio** (Dashboard) | `/` | Widgets Q1–Q9 | 1 |
| **Transacciones** | `/transactions` | Lista, filtros, búsqueda, bulk edit, detalle | 1 |
| **Cuentas** | `/accounts` | Cuentas por tipo/institución, saldos, historial, reconciliación | 1 |
| **Plan** | `/plan` | Periodo actual, presupuesto, plantillas, cierre de mes | 2 |
| **Recurrentes** | `/recurring` | Pestañas **Próximos** (7/30/60/90 días), **Por aprobar** (bandeja; contador en la sidebar), **Coincidencias por revisar** (add-commitment-matching: sugerencias de vincular una transacción con una ocurrencia, con contador en la pestaña) y **Definiciones**; detalle de definición, tarjeta "Comprometido del periodo"; **Suscripciones** (`/recurring/suscripciones`, add-subscriptions: listado con estado y próxima renovación, alta con aviso de moneda distinta, detalle con historial de precios, propuesta de cambio de precio, cargos con tasa implícita, recorrido y cancelación ahora o al fin del ciclo, y vista de costo mensual/anual en moneda base con las tasas usadas); después calendario | 3 |
| **Metas** | `/goals` | Savings goals (`add-savings-goals`): listado con progreso (barra y porcentaje en texto, nunca solo color), estado, aporte requerido por periodo y fecha esperada; detalle `/goals/{id}` con cuentas vinculadas, movimientos, plan mensual, simulación (what-if sin efectos) y recorrido; formulario `/goals/nuevo`; **reservas por cuenta** `/goals/reservas` (saldo, reservado, disponible y metas que reservan, con aviso de sobre-asignación); y **bandeja de sugerencias de aporte** (transferencias hacia una cuenta vinculada que se confirman o descartan; solo contador, sin notificación) | 4 |
| **Deudas** | `/debts` | Préstamos y **Tarjetas** (`add-credit-cards`: listado con utilización —texto y barra, nunca solo color— y próximo vencimiento; detalle `/debts/tarjetas/{id}` con ciclo abierto, estados de cuenta con diferencia emitido/recalculado y montos del banco, plan de pago, cuotas y calendario de cargos futuros), amortización | 4 |
| **Cripto & FX** | `/fx` | Conversiones, tasas, wallets, costo de conversión | 1 (manual) / 5 |
| **Reportes** | `/reports` | 16 reportes (14-reporting.md §7) | 1 / 7 |
| **Pronóstico** | `/forecast` | Forecasts con rangos y drivers | 8 |
| **Documentos** | `/documents` | Archivos, adjuntos, extractos | 6 |
| **Reglas** | `/rules` | Rules engine, perfiles de import | 6 |
| **Ajustes** | `/settings` | Workspace, monedas, categorías, tags, counterparties, miembros, preferencias, importaciones, seguridad | 1 |

Las secciones de fases no habilitadas no se muestran (feature flags por fase). Imports vive dentro de **Cuentas** (importar extracto en una cuenta) y como entrada en **Transacciones** (botón "Importar").

- **Desktop** (desde 768 px, `48em`): barra lateral izquierda agrupada, con los encabezados **Día a día** (Inicio, Transacciones, Cuentas) · **Planificar** (Planificación, Recurrentes, Metas, Deudas, Flujo de caja) · **Analizar** (Reportes, Pronósticos, Gastos atípicos, Cripto & FX) · **Organizar** (Documentos, Reglas, Clasificación) · **Ajustes**. Los grupos y la ubicación de Flujo de caja, Gastos atípicos y Clasificación son la decisión D525 (docs/86) y viven en `shell/nav.ts` (`NAV_GROUPS`); un test garantiza que cada sección está en un solo grupo. Selector de workspace en la barra superior. Búsqueda global / command palette `Ctrl+K`: fuera de alcance de este change.
- **Contador "por aprobar"** (Phase 3, `add-recurrence-engine`): el ítem **Recurrentes** de la sidebar muestra el número de ocurrencias `DUE`/`OVERDUE` de definiciones en modo `PENDING_APPROVAL`; los modos `AUTO_CREATE` y `NOTIFY_ONLY` no cuentan (D114).
- **Mobile** (as-built de refine-mobile-navigation, D503, D525 y D526; bajo 768 px): barra inferior fija de 5 destinos, **Inicio · Transacciones · ＋ Registrar · Plan · Más**, con texto, objetivo táctil de al menos 44 × 44 px y `aria-current`. «＋ Registrar» es un enlace a `/transacciones/nueva` (no hay *sheet*: el alta es la página), solo para OWNER y EDITOR, y la barra no se dibuja en esa página. «Más» abre un `<dialog>` modal (`showModal()`, cierra con Escape, «Cerrar» o un toque en el fondo, y devuelve el foco a «Más») con los mismos grupos de la barra lateral; si la sección actual no tiene destino propio, «Más» lleva una marca y su nombre accesible incluye la sección. Con un campo de texto, lista o área de texto enfocado la barra se oculta (`:has()`), para no quedar sobre el teclado virtual. Bajo 640 px la barra superior ocupa una fila y el selector de workspace va arriba del todo en el cajón «Más».
- **Modelo de navegación (as-built, D521):** cada cambio de sección carga un documento nuevo (enlaces `<a href>` con el prefijo de idioma; sin `next/link`). La medición del change `adopt-client-navigation` (`tests/e2e/specs/navigation.spec.ts`, proyecto `inp`) dio, en un teléfono modesto emulado («Fast 4G» y CPU ×4), medianas de 1 386 a 1 718 ms hasta el contenido propio y de 1 397 a 1 745 ms de LCP, por debajo de los 2.5 s de NFR-PERF-004, así que no se migra. El paso entre documentos lleva la transición de M-29 (`@view-transition`, change `refine-perceived-performance`) como mejora progresiva.

### 2.2 Sitemap

```mermaid
flowchart TD
    ROOT[PFOS] --> HOME[Inicio]
    ROOT --> TX[Transacciones]
    TX --> TXL[Lista + filtros]
    TX --> TXD[Detalle: splits, documentos, historial, detalle contable]
    TX --> TXN[Nueva: gasto / ingreso / transferencia / conversión]
    TX --> IMP[Importar → Preview → Aprobación]
    ROOT --> ACC[Cuentas]
    ACC --> ACCD[Detalle cuenta: saldo, historial, transacciones]
    ACCD --> REC[Reconciliar]
    ACC --> INST[Instituciones]
    ROOT --> PLAN[Plan]
    PLAN --> BUD[Presupuesto del periodo]
    PLAN --> TPL[Plantillas]
    PLAN --> CLOSE[Cierre de mes]
    ROOT --> RECU[Recurrentes]
    RECU --> NEXT[Próximos]
    RECU --> APPR[Por aprobar]
    RECU --> DEFS[Definiciones]
    RECU --> SUBS[Suscripciones]
    RECU --> CAL[Calendario de flujo]
    ROOT --> GOALS[Metas]
    ROOT --> DEBT[Deudas]
    DEBT --> LOAN[Préstamo: amortización]
    DEBT --> CARD[Tarjeta: estados de cuenta]
    ROOT --> FX[Cripto & FX]
    FX --> CONV[Conversiones]
    FX --> RATES[Tasas]
    ROOT --> REP[Reportes]
    REP --> R16[16 reportes con drill-down → Transacciones filtradas]
    ROOT --> FC[Pronóstico]
    ROOT --> DOCS[Documentos]
    ROOT --> RULES[Reglas]
    RULES --> PROF[Perfiles de importación]
    ROOT --> SET[Ajustes]
    SET --> SWS[Workspace y miembros]
    SET --> SCUR[Monedas y reporting currency]
    SET --> SCAT[Categorías, tags, custom fields, counterparties]
    SET --> SPREF[Preferencias: idioma, formato, tema]
    SET --> SSEC[Seguridad y sesiones]
    SET --> SAI[Asistente IA — Phase 10]
```

## 3. Inicio (Home)

Responde las 9 preguntas definidas en 14-reporting.md §9.1. Wireframe desktop (12 columnas):

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ PFOS  [Workspace: Personal ▾]        🔍 Buscar (Ctrl+K)            [＋ Registrar]  👤 │
├──────────────┬───────────────────────────────────────────────────────────────────────┤
│ ▸ Inicio     │  Octubre 2026 · día 1 de 31            Comparar: [mes anterior a la fecha ▾]│
│   Transacc.  │ ┌─ Q1 ¿Cuánto tengo? ──────────┐ ┌─ Q2 Disponible para gastar ────────┐ │
│   Cuentas    │ │ Liquidez       Bs 12 480,00  │ │ Bs 3 210,00  hasta el 25/10 (cobro)│ │
│ Planificar   │ │  BOB  Bs 8 230,00            │ │  − pagos próximos   Bs 1 890,00    │ │
│   Plan       │ │  USD  $us 310,00             │ │  − metas            Bs   500,00    │ │
│   Recurrent. │ │  USDT 260,000000 USDT        │ │  ⓘ ver desglose                     │ │
│   Metas      │ │ tasa 6,96 · 01/10/2026 ⓘ     │ └────────────────────────────────────┘ │
│   Deudas     │ └──────────────────────────────┘                                        │
│ Analizar     │ ┌─ Q3 Presupuesto del mes ────────────────────────────────────────────┐ │
│   Reportes   │ │ Gastado Bs 4 120 / Bs 7 000  ███████░░░░░ 59 %  ▲ ritmo 1,1× ⚠        │ │
│   Pronóst.   │ │ Restaurantes  ██████████▌ 105 % ⛔ excedido   Supermercado ████░ 62 %  │ │
│   Cripto&FX  │ └──────────────────────────────────────────────────────────────────────┘ │
│ Organizar    │ ┌─ Q4 Vencen pronto (7 días) ──┐ ┌─ Q5 Próximos 30 días ──────────────┐ │
│   Documentos │ │ 03/10 Internet   − Bs 199,00 │ │  saldo proyectado  ╲__╱‾‾‾          │ │
│   Reglas     │ │ 05/10 Tarjeta X  − Bs 1 450  │ │  mínimo Bs −210 el 14/10 ⚠ RIESGO   │ │
│ ⚙ Ajustes    │ │ 06/10 Spotify    − $us 5,99  │ │  Sugerencia: convertir 40 USDT      │ │
│              │ └──────────────────────────────┘ └────────────────────────────────────┘ │
│              │ ┌─ Q6 Dónde gasto más ─────────┐ ┌─ Q7 ¿Estoy ahorrando? ─────────────┐ │
│              │ │ Supermercado Bs 1 210 ▲ 12 % │ │ Tasa de ahorro 18,4 % (3 m: 15,2 %) │ │
│              │ │ Transporte   Bs   640 ▼  5 % │ │ ▁▃▅▄▆ últimos 6 meses               │ │
│              │ └──────────────────────────────┘ └────────────────────────────────────┘ │
│              │ ┌─ Q8 Metas y deudas ──────────┐ ┌─ Q9 Requiere tu atención (5) ──────┐ │
│              │ │ Viaje ████░░ 64 %  a tiempo ✓│ │ • 3 transacciones sin categoría    │ │
│              │ │ Deuda total Bs 18 300  ▼ 2 % │ │ • Import Banco X listo para revisar│ │
│              │ │ DTI 22 % ⚠                   │ │ • Cuenta Ahorro sin reconciliar 34d │ │
│              │ └──────────────────────────────┘ └────────────────────────────────────┘ │
└──────────────┴───────────────────────────────────────────────────────────────────────┘
```

Mobile: una columna en orden Q2 → Q1 → Q4 → Q3 → Q5 → Q9 → Q6 → Q7 → Q8 (lo accionable primero); cada card colapsable; FAB/bottom-nav `＋`.

**Phase 3 (`add-upcoming-payments`, docs/35 D148):** el Home agrega la sección "Pagos y compromisos" justo después del dinero disponible, con la tarjeta del total comprometido del periodo (Q4 de docs/00 §6) y la de próximos pagos (Q8 de docs/00 §6): 7 días y hasta 5 ítems (vencidos y pendientes primero, estado con texto y glifo, nunca solo color) con "y N más" y enlace a la vista completa `/pagos-proximos` (selector 7/14/30/60/90 días, por defecto 30; tabla accesible con totales por moneda y consolidado, "valorado con la tasa de hoy", comprometido del periodo, saldo proyectado por cuenta rotulado como proyección e indicador de pagos sorpresa con su limitación). Sin compromisos ni pendientes ambas tarjetas dicen que no hay datos y ofrecen crear un compromiso (sin 0,00). Aprobar, omitir y vincular se hacen en Pagos recurrentes.

**Phase 4 (`add-spendable-amount`, docs/37 D209–D218):** el Home agrega la tarjeta de Q5 \"¿Cuánto puedo gastar?\" justo después del dinero disponible y antes de \"Pagos y compromisos\". Muestra la cifra principal \"Libre de compromisos\" en la moneda de reporte, el desglose por moneda con cada término (líquido, −reservado para metas, −comprometido, −aportes planificados y −reserva mínima solo si existe) siempre visible, la segunda vista \"Según tu presupuesto\" (o \"No hay presupuesto de este periodo\" con \"Crear presupuesto\", sin 0,00), el faltante por moneda (\"En BOB faltan X: conviene convertir\"), \"N pagos sin monto\" y \"N tarjetas sin pago programado\", y el estado de alerta del disponible negativo con texto e icono (nunca solo color, nunca 0,00); en los últimos 7 días del periodo enlaza a los próximos pagos (Q8) y siempre a la vista de detalle `/disponible` (compromisos descontados con fecha y marca de vencido, reservado por cuenta con su tope, aportes planificados por meta, tasas usadas con atribución; cuelga del Inicio en la navegación). Sin cuentas líquidas muestra un estado vacío con \"Crear cuenta\". Con Q5 habilitada ya no queda la sección \"Próximamente\" del Home. i18n es/en/pt (`Dashboard.spendable.*`).

**Phase 7 (`add-historical-budgets`, D390-D394):** el plan del periodo (y el periodo sin plan) ofrece "Sugerir desde el historial": un panel con método (promedio de los últimos N periodos o mismo periodo del año anterior), N, ajuste % y redondeo; la tabla muestra por línea el monto vigente, el sugerido (editable al elegir la línea), la diferencia (texto e icono) y el estado (con sugerencia, historia insuficiente, no aplica), con la explicación desplegable armada desde códigos (periodos con su real, rango, cerrado o no, estado; valores usados, promedio, mediana, ajuste, redondeo) y acciones para excluir o reincluir periodos; nada se elige solo, "Revisar" resume lo que cambia y "Aplicar al plan" confirma. Cada línea aplicada muestra "Sugerido desde el historial" y "modificado después" si el monto vigente ya no es el aplicado; `BUDGET_SUGGESTION_STALE` ofrece "Volver a calcular". Un VIEWER ve la vista previa sin elegir. i18n es/en/pt (`Suggestions.*`).

## 4. Flujos clave

### 4.1 Quick add (gasto/ingreso)

```mermaid
flowchart LR
    A[＋] --> B[Monto · teclado numérico<br/>con coma decimal] --> C[Categoría<br/>sugeridas por uso/hora/lugar] --> D[Cuenta<br/>default: última usada] --> E{Guardar}
    E --> F[Aviso persistente: Gasto registrado · Deshacer · Ver]
    B -.opcional.-> G[Descripción, fecha, tags, adjuntar foto, split]
```

- Tipo por defecto: **Gasto**; segmented control `Gasto | Ingreso | Transferencia | Conversión`.
- Monto primero, con moneda de la cuenta seleccionada visible al lado (`Bs`), cambiable.
- Fecha por defecto: hoy (TZ workspace); chips "Ayer", "Elegir".
- **Deshacer** = `void` (reversa) si ya se posteó — explicado como "Deshacer" en UI. El aviso con «Deshacer» es **persistente** hasta cerrarlo o salir de la página (D508; sin el límite de 10 s original); después se anula desde el detalle.
- Idempotency-Key generado por el cliente al abrir el formulario (doble tap no duplica).
- **As-built (`add-quick-capture`, 2026-11-25):**
  - **Monto primero.** En el alta, el orden del DOM es monto → tipo → categoría → cuenta → fecha → resto (sin CSS `order`) y el monto toma el foco al abrir `/transacciones/nueva` (`inputmode="decimal"`, `enterkeyhint="next"`). La edición conserva su orden y no mueve el foco.
  - **Registrar y seguir (D502).** «Registrar» deja el formulario en la misma URL, con tipo, cuenta, fecha y estado conservados, el resto vacío, una `Idempotency-Key` nueva y el foco en el monto. «Registrar e ir al detalle» conserva la navegación anterior (`?aviso=registrada`).
  - **Aviso persistente (D508).** Cada registro publica «Gasto de Bs 45,00 registrado» con «Deshacer» y «Ver» en la región de avisos (abajo, `role="region"` «Avisos»). «Deshacer» anula con el `void` existente (reversa, auditoría y evento) sin límite de tiempo; el aviso pasa a «Registro anulado». No se guarda entre documentos: una recarga empieza sin avisos. Hasta 3 avisos visibles; entra el cuarto y sale el más antiguo.
  - **Cuenta recordada (D510).** La última cuenta usada va en `localStorage` del dispositivo (`pfos:last-account:v1:<usuario>:<workspace>`, solo el id), sin `PATCH /me`. Orden: `?cuenta=` → recordada si sigue activa → vacío.
  - **Acceso «＋ Registrar»** en la barra superior para quien puede editar, oculto en el alta; a 360 px solo se ve el «＋» (nombre accesible «Registrar», objetivo de 44 px).
  - **Región de avisos.** Anuncio una sola vez con `document.ariaNotify` (con «Acciones disponibles» si hay acciones) y respaldo `role="status"`; mostrar un aviso no mueve el foco; cerrar mueve el foco al aviso vecino o a donde estaba.
- Offline (futuro): cola local con estado "pendiente de sincronizar".

### 4.2 Transferencia

Campos: Desde (cuenta) → Hacia (cuenta), monto, fecha. Si las monedas difieren, el formulario **se convierte** en conversión (4.3) con aviso. Pago de tarjeta de crédito = transferencia a cuenta de tarjeta; el formulario lo etiqueta "Pago de tarjeta" y sugiere el monto del estado de cuenta / mínimo ("Total para no generar intereses" y "Pago mínimo", según lo que falta del último estado emitido; si la moneda del origen difiere se convierte, como siempre). En Próximos pagos el pago de tarjeta se rotula "Pago de tarjeta · <nombre>" y se marca como estimado antes del cierre.

### 4.3 Conversión USDT → BOB con fee

```
┌─ Nueva conversión ─────────────────────────────────────────┐
│ Vendo   [ 100,000000 ] USDT   desde [Wallet USDT ▾]        │
│ Recibo  [   685,00   ] Bs     en    [Banco BOB ▾]          │
│ Tasa cotizada [ 6,90 ] Bs/USDT   (referencia hoy 6,93 ⓘ)   │
│ Comisiones  ＋ agregar                                      │
│   • Comisión P2P   [ 5,00 ] Bs  (categoría: Comisiones)    │
│ ─────────────────────────────────────────────────────────── │
│ Tasa efectiva 6,85 Bs/USDT · Costo total Bs 5,00 + spread   │
│ Bs 3,00 vs referencia (0,4 %)                               │
│ Contraparte [ Vendedor P2P ▾ ]  Adjuntar comprobante 📎     │
│                                   [Cancelar] [Registrar]   │
└────────────────────────────────────────────────────────────┘
```

- El usuario puede ingresar **dos de tres** (monto vendido, monto recibido, tasa) y el tercero se calcula; las comisiones se suman/restan explícitamente. Coherente con el ejemplo de ARCHITECTURE §4.2 (`100 USDT → 690 BOB bruto, 5 BOB fee, 685 BOB neto`).
- La precisión de USDT se muestra con la escala de la moneda (6) en el formulario; en listas se puede mostrar abreviada (§8.4).
- El resumen muestra **tasa efectiva** y **costo** (fees + spread) para educar sobre el costo real.

### 4.4 Split

En el detalle o al registrar: "Dividir" → filas `{categoría, monto, tags, nota}`; barra "Restante por asignar: Bs 0,00" debe llegar a 0 para guardar; botón "Repartir en partes iguales" (usa largest remainder, sin centavos perdidos).

### 4.5 Reconciliar

1. Cuenta → "Reconciliar" → ingresar saldo del extracto y fecha de corte (o viene del import).
2. Lista de transacciones no reconciliadas hasta la fecha con checkbox (marcadas = presentes en el extracto); contador en vivo **Diferencia: Bs 0,00** (verde ✓ "Cuadra" / ámbar ⚠ "Diferencia de Bs 12,50").
3. Diferencia ≠ 0 → asistente de diagnóstico (13-import-architecture.md §9) y como última opción "Registrar ajuste" con motivo obligatorio.
4. Confirmar → transacciones `reconciled` (icono 🔒 en listas).

### 4.6 Cierre de mes

Checklist guiado en Plan → "Cerrar septiembre":
1. ✓ Sin transacciones sin categoría (o aceptarlas como "Sin categoría").
2. ✓ Cuentas reconciliadas (o marcar excepción).
3. ✓ Pending resueltos.
4. ✓ Revisión de presupuesto: excedidos, rollover a octubre (preview).
5. Resumen del mes (ingresos, gastos, ahorro, NW) → **Cerrar periodo** (confirmación; explica que no se podrán registrar transacciones con fecha de septiembre sin reabrir).

### 4.7 Preview de import

```
┌─ Importar extracto · Banco X · Cuenta Corriente BOB ── paso 3 de 4: Revisar ─┐
│ 248 filas · ✓ 201 nuevas · ⧉ 38 ya importadas · ⚠ 6 posibles duplicados ·   │
│ ✕ 3 con errores                     Saldo extracto Bs 8 230,00 · Diferencia 0 ✓│
│ [Todas] [Nuevas] [Posibles duplicados ⚠ 6] [Errores ✕ 3] [Sin categoría 17]  │
│ ┌──┬──────────┬────────────────────────┬──────────────┬──────────┬────────────┐│
│ │☑ │ 12/09/26 │ COMPRA SUPERMERCADO…   │ − Bs 245,30  │ Supermerc│ ✓ nueva    ││
│ │☐ │ 13/09/26 │ PAGO QR CAFÉ           │ − Bs 18,00   │ Restaur. │ ⚠ 0,93 ⧉   ││
│ │  │          │  ↳ coincide con "Café" registrado a mano 13/09 · [Fusionar]     ││
│ │  │          │    [Crear nueva] [Omitir]                                       ││
│ │✕ │ 14/09/26 │ ???                    │ "1.234"      │          │ número     ││
│ │  │          │  ↳ ambiguo: ¿1 234,00 o 1,234? [Corregir]                       ││
│ └──┴──────────┴────────────────────────┴──────────────┴──────────┴────────────┘│
│                                [Cancelar import]  [Aprobar 207 transacciones] │
└───────────────────────────────────────────────────────────────────────────────┘
```

Pasos: 1 Archivo → 2 Mapeo de columnas (solo si no hay perfil; vista previa de 20 filas, selector de formato de fecha/decimal) → 3 Revisar → 4 Resultado (con reconciliación). Progreso con barra y etapa actual durante el procesamiento (polling).

**Phase 3 (`add-basic-csv-import`, `/imports`):** asistente de 4 pasos Subir y mapear → Revisar → Aprobar → Progreso y resultado, sin categoría, sin fusionar y sin saldo de extracto: la revisión muestra los conteos por clasificación, salidas y entradas a crear y el saldo actual → resultante; cada posible duplicado muestra su candidato (gasto, ingreso o pata de transferencia) con "Crear de todos modos" / "Omitir, es el mismo" / "Excluir"; las transacciones se crean `POSTED` sin categoría y se categorizan después con la edición masiva de Transacciones. Todo texto del archivo se muestra escapado.

**Phase 6 (`add-import-pipeline`, `/imports` y `/imports/profiles`):** el asistente parte de un **documento** subido (componente de adjuntos) y muestra el progreso por etapa con `aria-live`; aplica el perfil de la cuenta o de la institución, o abre el asistente de mapeo con los perfiles candidatos y las columnas faltantes («guardar como perfil»). La revisión filtra por nuevas, ya importadas, posibles duplicados por confianza, inválidas, sin categoría y por regla; cada candidato muestra puntaje y señales, con la preselección editable; permite edición por fila y en lote, origen por campo (regla y versión), marcar transferencia o conversión, confirmar coincidencias con compromisos (una a una o «las de confianza alta») y ver el saldo del extracto con su diferencia. El resultado muestra conteos, cobertura de reglas, la oferta de reconciliación o la diferencia y **deshacer** con vista previa de las bloqueadas y la opción parcial. Los textos importados se escapan siempre. La página de perfiles lista por institución, versiones y archivado. Textos en es/en/pt, formato es-BO, zona America/La_Paz, accesible (axe sin violaciones serias).

**Phase 6 (`add-pdf-statement-parser`, `/imports`):** el selector acepta `.pdf`. En la revisión de un extracto PDF aparece el bloque «Lectura del extracto PDF» (`aria` con título): el diseño detectado y su versión (con el botón «Fijar el diseño … en esta cuenta», que crea un perfil PDF de la cuenta sin edición de columnas), las páginas leídas contra las declaradas, la coherencia de los saldos del extracto con los movimientos, la **diferencia entre el saldo inicial del extracto y el saldo de la cuenta el día anterior** (solo se muestra; no impide aprobar) y la advertencia «no pudimos verificar que el extracto sea de esta cuenta» cuando la cuenta no tiene sus últimos 4 dígitos registrados. Si la lectura falla (`PARSE_FAILED`) se muestran el mensaje del código y el detalle estructural (páginas sin texto, páginas y líneas no leídas «página:línea», diferencia, motivo de la extracción), nunca texto del extracto; para un PDF escaneado: «Este PDF no tiene texto (parece escaneado o fotografiado). Descarga el extracto digital desde tu banca por internet o registra los movimientos a mano.» en es, en y pt.

### 4.8 Recurrentes (`/recurring`, Phase 3, `add-recurrence-engine`)

- **Próximos**: lista de pagos de 7/30/60/90 días (atrasados primero) con estado en texto + icono (Programada, Próxima, Atrasada, Creada, Vinculada, Omitida, Cancelada; NFR-USAB-104) y acciones **Aprobar** (en la API, `materialize`), **Vincular**, **Omitir** y **Editar** monto o fecha. **Vincular** abre un buscador de transacciones filtrado por cuenta, tipo y ±15 días.
- **Por aprobar**: bandeja de las ocurrencias `DUE`/`OVERDUE` de definiciones en modo `PENDING_APPROVAL`, con el contador de la sidebar. Una ocurrencia de modo `NOTIFY_ONLY` no entra en la bandeja pero se puede aprobar o vincular igual (D114). Si la creación automática fue rechazada (periodo o cuenta cerrados), la ocurrencia queda atrasada con el código de error visible (D129).
- **Definiciones**: lista con estado, próxima fecha y monto; crear/editar con selector de cadencia, **vista previa de las próximas 6 fechas** con el ajuste de fin de semana aplicado y aviso de fin de mes (día 29–31 → último día del mes). Cambiar "esta y las siguientes" informa cuántas ediciones individuales se descartan (D123).
- **Detalle de definición**: versiones, ocurrencias y recorrido (patrón "Recorrido", §6.1). Tarjeta **Comprometido del periodo** con desglose por moneda y consolidado en la moneda base; los pagos `VARIABLE` se informan como "N pagos sin monto" (D115).
- **Coincidencias por revisar** (`add-commitment-matching`): cada tarjeta muestra la ocurrencia y la transacción, la **confianza en texto** (Confianza alta, media o baja, con su puntaje; se muestran también las de confianza baja, D132; el icono y el color solo refuerzan), los **motivos** ("mismo monto", "1 día de diferencia con el vencimiento", "contraparte sin indicar"), la marca **Ambigua** cuando hay otra candidata con el mismo puntaje y las acciones **Confirmar** y **Descartar** (solo EDITOR/OWNER; un VIEWER ve la sugerencia sin acciones). No hay notificación por sugerencia (D135): solo el contador de la pestaña. Nada se vincula hasta confirmar. En el **detalle de la transacción** un aviso "Esto parece el pago de Internet (20/10/2026)" y en el **detalle de la ocurrencia** "Parece pagado con la transacción del 19/10/2026" ofrecen las mismas acciones. En el detalle y la edición de una definición, **Coincidencia sugerida** muestra y permite cambiar la tolerancia de monto (0–100 %) y la ventana de fechas (0–15 días) con sus valores por omisión visibles (±2 % fijo, ±25 % estimado, ±5 % rango; ±5 días).
- Accesible con teclado; montos con la escala de la moneda.

### 4.9 Deudas → Préstamo (`/debts`, Phase 4, `add-loans`)

- **Lista de préstamos**: nombre, prestamista, principal pendiente ("Deuda Bs …"), próxima cuota y estado en texto + icono (Borrador, Activo, Saldado, Cancelado; NFR-USAB-104).
- **Alta**: dos caminos, **Préstamo nuevo** y **Préstamo en curso** (saldo pendiente a una fecha, sin desembolso). El formulario elige la cuenta del préstamo existente o la crea en el acto (D156) e incluye una **vista previa del cronograma** (sin guardar) que se recalcula con los términos: convención de días, frecuencia, cargos (fijos o sobre saldo, D161) y comisión retenida. Un préstamo en USD pagado desde una cuenta en BOB se rechaza (D157).
- **Detalle**: principal pendiente, saldo adeudado de la cuenta y **diferencia no registrada** (los movimientos manuales sobre la cuenta se permiten y se muestran como diferencia, D158), próxima cuota, atrasadas, acumulados de interés, comisiones, seguro e impuestos, y el **cronograma** con estado por cuota (Sin pagar, Pago parcial, Pagada; Vencida si corresponde) y esperado, pagado y diferencia por componente.
- **Registrar pago**: monto, fecha, cuenta y método; imputación automática con vista previa por cuota y componente, o **desglose explícito** de una cuota (Σ componentes = monto). Las diferencias contra lo esperado se muestran. **Anular último pago** solo se ofrece en el pago vigente más reciente.
- **Comparar con la tabla del banco**: carga por CSV (el navegador lee el archivo como texto), texto pegado o filas manuales, con mapeo de columnas, formato de fecha y separador decimal; la vista de comparación resalta la primera diferencia y las diferencias por componente, permite **explicar** (texto) y **exportar CSV**. El estado (Coincide, Sin explicar, Explicada) va en texto.
- **Amortización avanzada** (`add-loan-amortization-advanced`): el alta elige el **sistema** (francés, alemán, capital fijo con su capital por cuota, cronograma propio) y el tipo de tasa (fija o variable). En el detalle: **Pago extraordinario** (monto, fecha, comisión opcional y vista previa comparada de reducir plazo frente a reducir cuota con cuota, fin, interés restante y ahorro), **Cambiar tasa** (solo tasa variable, con vista previa), **Cargar cronograma propio** (grilla editable con la suma de capital en vivo, o «usar la tabla del banco» ya cargada) y el **historial de versiones** y de tasas (cada versión con su motivo, vigencia y cuotas que reemplaza; se puede ver el cronograma efectivo de cada una). Un préstamo con cronograma propio no ofrece prepago ni cambio de tasa.
- **Simulador** (`/debts/simulador`, Should): escenarios de extras únicos o mensuales en un préstamo y estrategias **avalanche** y **snowball** con un extra mensual; tabla comparativa (interés total, ahorro frente a no pagar extra, fecha libre de deudas, fin de cada préstamo), gráfico de saldo total por mes (líneas con trazo distinto además del color, leyenda y la tabla como alternativa textual), aviso de los préstamos fuera de la estrategia (otra moneda o cronograma propio) y exportación a CSV. No guarda nada.
- **Recorrido** (Should, D163): pestaña con el patrón de §6.1 y las exportaciones CSV y PDF.
- **Recurrentes** (§4.8): las cuotas aparecen como ocurrencias con el nombre del préstamo y el número de cuota; no se aprueban, vinculan, omiten ni editan desde ahí. La acción **Registrar pago** abre el formulario del préstamo prellenado (D162).
- Accesible con teclado; montos con la escala de la moneda; los textos cargados del banco se tratan como datos y se escapan.

## 5. Design tokens

Definidos como CSS variables propias `--pf-*` en `app/globals.css` (D506), con valores claros y oscuros (as-built de `add-dark-theme`, §9). Los nombres son **semánticos**; los valores concretos se ajustan en implementación verificando contraste.

### 5.1 Color base

| Token | Uso | Light (ref.) | Dark (ref.) |
|---|---|---|---|
| `--bg` / `--surface` / `--surface-raised` | Fondos | `#FFFFFF` / `#F8FAFC` / `#FFFFFF` | `#0B0F14` / `#121821` / `#1A2230` |
| `--fg` / `--fg-muted` | Texto | `#0F172A` / `#475569` | `#E2E8F0` / `#94A3B8` |
| `--border` | Bordes | `#E2E8F0` | `#273244` |
| `--primary` / `--primary-fg` | Acción principal | `#1D4ED8` / `#FFFFFF` | `#60A5FA` / `#0B0F14` |
| `--focus-ring` | Foco | `#2563EB` (2 px + offset) | `#93C5FD` |
| `--destructive` | Acciones destructivas (anular) | `#B91C1C` | `#F87171` |

### 5.2 Semántica financiera (nunca solo color)

| Token | Significado | Color (light/dark ref.) | Icono | Signo / formato | Etiqueta accesible |
|---|---|---|---|---|---|
| `--fin-income` | Ingreso | verde `#047857` / `#34D399` | `ArrowDownLeft` (entra) | `+ Bs 1 200,00` | "Ingreso" |
| `--fin-expense` | Gasto | neutro-oscuro `#0F172A` / `#E2E8F0` (no rojo: el gasto es normal) | `ArrowUpRight` (sale) | `− Bs 245,30` | "Gasto" |
| `--fin-transfer` | Transferencia | azul gris `#475569` / `#94A3B8` | `ArrowLeftRight` | sin signo + "→ Ahorro" | "Transferencia" |
| `--fin-conversion` | Conversión | violeta `#6D28D9` / `#A78BFA` | `RefreshCw` | `100 USDT → Bs 685,00` | "Conversión" |
| `--fin-neutral` | Ajuste/apertura | gris `#64748B` | `Scale` | según signo | "Ajuste" |
| `--fin-warning` | Cerca del límite / riesgo | ámbar `#B45309` / `#FBBF24` | `AlertTriangle` | | "Atención" |
| `--fin-over-budget` | Excedido / faltante | rojo `#B91C1C` / `#F87171` | `OctagonAlert` | `105 %` + texto "excedido" | "Excedido" |
| `--fin-ok` | Dentro del plan / cuadra | verde `#15803D` / `#4ADE80` | `CheckCircle` | | "En orden" |
| `--fin-pending` | Pendiente | gris con borde punteado | `Clock` | cursiva | "Pendiente" |
| `--fin-reconciled` | Reconciliada | — | `Lock` | | "Reconciliada" |

Reglas: el rojo se reserva para **problemas** (excedido, faltante, error), no para cualquier gasto. Comparaciones: un aumento de gasto usa `--fin-warning` + `▲` + texto "más que el mes pasado"; un aumento de ingreso/ahorro usa `--fin-ok` + `▲`.

### 5.3 Tipografía

- Familia: **fuentes del sistema** (`system-ui`, `Segoe UI`, `Roboto`…; D505): no se autohospeda Inter ni se cargan fuentes de terceros. Monoespaciada para IDs: `ui-monospace`/`Consolas`.
- **Montos siempre con numerales tabulares** (`tabular-nums`) y alineados a la derecha en tablas; código de moneda/símbolo alineado consistentemente.
- Escala (rem): `xs 0.75 · sm 0.875 · base 1 · lg 1.125 · xl 1.25 · 2xl 1.5 · 3xl 1.875 · display 2.25` (KPI principal). Line-height 1.5 texto, 1.2 KPIs.
- Pesos: 400 texto, 500 labels, 600 KPIs/títulos. Mínimo 16 px en inputs móviles (evita zoom iOS).

### 5.4 Espaciado, radios, elevación

- Escala de 4 px: `1=4, 2=8, 3=12, 4=16, 6=24, 8=32, 12=48`.
- Radios: `sm 4`, `md 8` (inputs, cards), `lg 12` (modales), `full` (chips).
- Elevación: 3 niveles (`raised`, `overlay`, `modal`); en dark mode se usa diferencia de superficie en vez de sombras.
- Densidad: `comfortable` (default) y `compact` (tablas de transacciones en desktop) como preferencia.
- Targets táctiles ≥ 44×44 px (supera el mínimo 24×24 de WCAG 2.2 2.5.8).

## 6. Componentes clave (propios, sin shadcn/ui)

`MoneyText` (formatea Money; props: `value`, `currency`, `display: symbol|code`, `signMode`, `kind` → aplica token semántico + icono + aria-label), `MoneyInput` (acepta coma decimal y pegado con formatos locales; produce string decimal; nunca `number`), `CurrencyBadge`, `AccountPicker`, `CategoryPicker` (con búsqueda, recientes, colores/iconos de categoría), `TransactionRow`, `StatusBadge`, `KpiCard`, `BudgetBar`, `ChartCard` (SVG propio + tabla alternativa), `EmptyState`, `ConfirmDialog` y `ConfirmPanel` (patrón de confirmación en dos niveles, ver §6.2), `ProblemAlert` (mapea RFC 9457 → texto), `ProblemAlert` (mapea RFC 9457 → texto).

### 6.1 Patrón "Recorrido" (reporte de máquina de estados, docs/31 D37)

Pestaña **Recorrido** en el detalle de transacción y de cuenta (`add-lifecycle-timeline`): arriba, un **diagrama SVG** generado desde la máquina declarada del agregado (`GET W/lifecycle-machines/{aggregateType}` o `machine` del recorrido) con un **layout fijo por máquina** (estados en columnas según el flujo principal; `VOIDED`/`ARCHIVED` a un costado); estados visitados y transiciones recorridas destacados y **numerados en el orden en que ocurrieron** (la creación es el punto de entrada y no se numera), el estado actual con énfasis y lo no recorrido atenuado; abajo, la **línea de tiempo** (transición en español, origen → destino, actor, fecha/hora en la zona del workspace, motivo, chip "derivada", enlaces "ver revisión n" y "ver asientos" en vista técnica). La línea de tiempo es la **alternativa accesible** del diagrama (`role="img"` + `aria-describedby`); bajo 768 px el diagrama pasa a orientación vertical y la línea de tiempo sigue disponible. Si el recorrido no arranca en una creación se muestra "historia previa incompleta". No usa ECharts: el diagrama es estático y determinista.

Por docs/31 D52 (`add-lifecycle-timeline` tareas 9.x): el mismo patrón se ofrece para **categorías y contrapartes** (acción "Recorrido" en el árbol de categorías y en la lista de contrapartes, panel o diálogo accesible, layout fijo de dos estados `Activa` ⇄ `Archivada`) y toda vista del recorrido suma las acciones **"Exportar CSV"** y **"Exportar PDF"** (botones secundarios junto al título; descarga directa, sin modal). Desde `add-loans` el patrón también cubre el **préstamo** (pestaña Recorrido del detalle, máquina `LOAN_LIFECYCLE`; los pagos y sus anulaciones son anotaciones).

Fusión de categorías y contrapartes (change `fix-ui-followups-merge-label-escape`, D530): la transición `MERGE` de la origen se muestra como «Fusionada en «Supermercado»» y la anotación `MERGED_FROM` de la destino como «Fusión desde «Super»» con las porciones (o transacciones) reasignadas; el nombre es el de `detailRefs.label`, congelado al fusionar (renombrar después no lo cambia). Un recorrido sin `label` (fusión anterior) se ve como antes.

### 6.2 Confirmaciones y errores de formulario (change `refine-web-accessibility-foundations`)

- **Confirmación en dos niveles.** Las acciones **irreversibles o con efecto contable** (anular, revertir un import, reabrir un periodo, eliminar, archivar, descartar, revocar, cancelar o terminar un plan, una meta, una suscripción o una recurrencia) se confirman en `ConfirmDialog`: un `<dialog>` nativo abierto con `showModal()` y `role="alertdialog"`; el navegador aporta la inertización del resto de la página, la contención del foco, Escape y la devolución del foco al disparador. Las acciones **reversibles o con formulario propio** (pausar o reanudar, aprobar, omitir, editar o vincular una ocurrencia, solicitar un export, cargar los datos de demostración) usan `ConfirmPanel`, en línea. En ambos, el foco inicial va a «Cancelar» (la acción segura), que precede a la confirmación en el orden de tabulación, y al cancelar el foco vuelve al control que abrió la confirmación.
- **Foco al error.** Tras un envío rechazado por la validación, el foco va al primer campo inválido en el orden del DOM (que es el orden visual: no se reordena con CSS) o, en los formularios largos (alta y edición de préstamo, alta y edición de tarjeta, mapeo de columnas del import), al **resumen de errores** (`ErrorSummary`: conteo con plural ICU y un enlace por campo). El error del campo se enlaza con `aria-describedby` y `aria-invalid`; no es región viva.
- **Validación al salir del campo** solo para los montos de gasto, transferencia y conversión: el error aparece al salir de un campo modificado y desaparece en cuanto el valor es válido; un obligatorio vacío sin tocar no muestra error hasta el envío.
- **Movimiento reducido.** Sin anulación global: cada animación o transición se declara junto a su regla, dentro de `@media (prefers-reduced-motion: no-preference)`. Un test estático de las hojas de estilo lo vigila.
- **Colores forzados y pestañas.** El ítem actual de la navegación lleva un borde con `currentColor`; las pestañas van en una sola fila con desplazamiento horizontal y el seleccionado se marca con un borde, sin cambiar el ancho.

## 7. Convenciones de gráficos (SVG propio)

| Convención | Regla |
|---|---|
| Color de categoría | Cada categoría tiene `colorToken` estable asignado al crearla (paleta categórica de 12 colores accesibles, ciclo con patrón si > 12). Mismo color en todos los gráficos y chips. |
| Paleta | Categórica validada para daltonismo (base tipo Okabe-Ito extendida) y contraste ≥ 3:1 contra el fondo en light y dark. Secuencial (un tono) para heatmaps; divergente solo para variaciones ±. |
| Signos | Gastos se grafican como **magnitudes positivas** en reportes de gasto (barras hacia arriba); en Income vs Expenses ambos positivos lado a lado. En cash flow / waterfall, salidas negativas debajo del eje. El eje y la leyenda lo indican. |
| Ingreso vs gasto | Ingreso `--fin-income`, gasto un neutro/azul oscuro (no rojo); savings como línea. |
| Proyecciones | Línea punteada + banda sombreada (intervalo); leyenda "Rango probable 80 %". |
| Ejes | Formato abreviado es-BO (`Bs 12,5 mil`) en ejes; valor exacto en tooltip. Eje Y comienza en 0 para barras. |
| Interacción | Tooltip con valor exacto, moneda y % del total; clic = drill-down; teclado: foco por serie con `aria` y patrones (`decal`) en el SVG propio. |
| Accesibilidad | Cada gráfico tiene **tabla de datos alternativa** ("Ver como tabla") y resumen textual (`aria-describedby`). Patrones (`decal`) activables para no depender del color. |
| Donut/pie | Solo ≤ 6 segmentos; resto agrupado "Otros". Preferir barras ordenadas. |
| Tema | Colores de los gráficos tomados de los tokens `--pf-*` (tema claro hoy; el oscuro llega con L3). |

## 8. Formato de moneda, números y fechas

### 8.1 Moneda — `Intl.NumberFormat`

- Locale por defecto `es-BO`. Se encapsula en `@pf/web/format` (`formatMoney(money, opts)`) con caché de formatters.
- Entrada: `Money` como **string decimal** (ARCHITECTURE §4.7). El formateo usa `Intl.NumberFormat.prototype.format` con **string** (soportado por motores modernos sin pérdida de precisión vía `formatToParts` con strings decimales; si el entorno no lo garantiza, se usa decimal.js para producir la parte entera/fraccionaria y se aplican los separadores del locale). **Nunca** `Number(amount)` para montos de cripto con 18 decimales.
- Separadores es-BO: miles `.` y decimal `,` (`12.480,00`). Validar en SPIKE: la salida de ICU para `es-BO` (algunas versiones usan espacio fino o punto); se fija explícitamente si difiere de la expectativa del owner.

### 8.2 Símbolo vs código

| Contexto | Display | Ejemplo |
|---|---|---|
| Moneda base del workspace, en listas y KPIs | Símbolo local | `Bs 685,00` |
| Otras fiat | Símbolo desambiguado | `$us 310,00` (USD; convención boliviana) o `US$` — preferencia |
| Cripto | **Código** detrás | `260,000000 USDT`, `0,00125000 BTC` |
| Tablas multi-moneda, exports, reportes consolidados | **Código ISO** | `BOB 685,00`, `USD 310,00` |
| Lectores de pantalla | Nombre completo | "685 bolivianos", "310 dólares estadounidenses" |

`$` solo nunca se usa (ambiguo).

### 8.3 Negativos y signos

- Por defecto: signo menos tipográfico `−` (U+2212) prefijo: `− Bs 245,30`. Ingresos con `+` explícito en listas de transacciones; saldos sin `+`.
- Opción contable (preferencia): paréntesis `(Bs 245,30)` en reportes.
- Saldo de tarjeta de crédito: se muestra como **"Deuda Bs 1 450,00"** (positivo con etiqueta), no como negativo, aunque el ledger lo guarde negativo (ARCHITECTURE §4.1). Lo mismo aplica al saldo de la cuenta de un préstamo (`add-loans`).

### 8.4 Precisión: display vs storage

| Moneda | Storage (`currency.scale`) | Display por defecto | Display en detalle/edición |
|---|---|---|---|
| BOB, USD | 2 | 2 | 2 |
| USDT | 6 | 2 en listas/KPIs (`260,00 USDT`) | 6 (`260,000000`) |
| BTC | 8 | 8 (o 6 significativos con `≈`) | 8 |
| ETH | 18 | 6 con `≈` | 18 (con copiar) |

- Si el display trunca precisión, se marca con `≈` y el tooltip muestra el valor exacto. **El redondeo de display nunca afecta cálculos** (los totales se calculan en backend con Decimal).
- Inputs aceptan hasta la escala de la moneda; más decimales → error de validación inline ("USDT admite hasta 6 decimales").

### 8.5 Fechas y horas

- Fecha de negocio: `dd/MM/yyyy` (`01/10/2026`) en es-BO; formatos relativos en listas recientes ("Hoy", "Ayer", "lun 29/09"). Meses: "octubre 2026".
- Instantes (auditoría, `generatedAt`): `01/10/2026 14:03` en TZ del workspace con indicación de zona en tooltip.
- `Intl.DateTimeFormat` con `timeZone` del workspace (`America/La_Paz`); fechas de negocio (`YYYY-MM-DD`) se tratan como fechas civiles **sin** conversión de zona (evita el bug de "un día menos").
- Semana inicia lunes.

## 9. Dark mode

As-built de `add-dark-theme` (lote L3 de [docs/78](78-propuesta-mejora-ui-ux-modern-web.md); D500 y D501 de [docs/79](79-ui-ux-modern-web-decisions.md)):

- **Qué sigue qué.** El tema sigue al sistema (`prefers-color-scheme`). La preferencia propia (`system` | `light` | `dark`) se elige en **Mis preferencias** y vive en `preferences.theme` de `/me` (sin cambio de contrato; ausencia = `system`). **No hay interruptor de tema en la barra superior** (D501). `PATCH /me` solo incluye `preferences.theme` si el valor cambió: cada `PATCH` sube la versión del perfil y genera auditoría.
- **Tokens.** Los claros viven en `:root` de `app/globals.css`; los oscuros, en dos bloques de valores idénticos (`@media (prefers-color-scheme: dark) { :root:not([data-theme='light']) }` y `:root[data-theme='dark']`), no con `light-dark()` (Newly, D500). `:root` declara `color-scheme: light dark`, y `[data-theme]` lo fija a un esquema. Valores propios (no inversión automática): los de § 5.1 más los que fijó el test de contraste (`--pf-surface-sunken` `#202a3a`, `--pf-border-strong` `#475569`, `--pf-primary-hover` `#93c5fd`, `--pf-primary-soft` `#172a4d`, `--pf-fin-expense` `#e2e8f0`, `--pf-fin-transfer` y `--pf-fin-neutral` `#94a3b8`, `--pf-warning-*`). Sombras casi nulas: la elevación se expresa con la diferencia de superficie.
- **Tokens nuevos.** `--pf-track`, `--pf-card-border`, `--pf-warning-accent`, `--pf-fin-expense-soft` (el gasto atenuado del Home, que conserva su `#334155` claro hasta que el owner responda la pregunta 1 de [docs/82](82-ui-lotes-l3-l5-questions.md)) y los del diagrama de recorrido (`--pf-chart-on`, `--pf-chart-on-strong`, `--pf-chart-on-fg`, `--pf-chart-off`, `--pf-chart-visited`, aplicados con clases `.pf-lc-*`). El bloque de 13 tokens de `.pf-home` se eliminó.
- **Sin colores literales fuera de la hoja de tokens.** `src/ui/common/colors.test.ts` falla ante cualquier hexadecimal, `rgb()` o `hsl()` fuera de `app/globals.css` (excepción marcada: el color inicial de una categoría, que es un dato del usuario).
- **Primera pintura sin destello y sin scripts en línea** (la CSP por nonce no cambia). Una cookie espejo `pfos_theme` (`light` | `dark`; sin cookie = sistema; sin `HttpOnly`; `Path=/; SameSite=Lax; Max-Age=31536000`; `Secure` en HTTPS) la escribe el cliente al guardar, el BFF en el callback de login (lee `preferences.theme` del mismo `GET /me` del aprovisionamiento) y `SessionProvider` al reconciliar si otro dispositivo cambió el tema (un solo documento con destello). El layout raíz la lee con `cookies()` y pone `<html data-theme>`; `generateViewport` emite `color-scheme` y `theme-color` (uno por esquema con «Sistema», uno solo con tema propio). Los valores de `theme-color` salen de `THEME_COLOR` (`src/ui/common/theme.ts`), que `contrast.test.ts` compara con `--pf-bg`.
- **Contraste medido.** `src/ui/common/contrast.test.ts` mide los pares de texto, controles, foco y gráficos en los dos esquemas (≥ 4.5:1 texto, ≥ 3:1 controles, foco y series) y exige que los dos bloques oscuros coincidan; `a11y.spec.ts` repasa las pantallas principales en oscuro con axe.
- **Impresión** siempre en claro (`@media print` con los tokens claros).
- Gráficos y diagramas usan solo tokens; patrones y texto acompañan al color en ambos temas. Imágenes y adjuntos con fondo neutro; no se invierte el color de documentos.
- Fuera de alcance: el tema del inicio de sesión de Keycloak (pregunta 3 de docs/82) y las barras de desplazamiento personalizadas.

## 10. Accesibilidad — WCAG 2.2 AA

| Área | Requisito |
|---|---|
| Contraste | Texto ≥ 4.5:1; texto grande y componentes UI/gráficos ≥ 3:1 (1.4.3, 1.4.11) |
| Uso del color | Nunca único portador de significado (1.4.1): icono + signo + texto |
| Teclado | Todo operable por teclado; orden lógico; atajos (`N` nueva transacción, `/` buscar) desactivables (2.1.4); sin trampas de foco en modales |
| Foco | Visible y no oculto por headers sticky (2.4.7, **2.4.11** Focus Not Obscured) |
| Targets | ≥ 24×24 px (**2.5.8**); se usa 44 px en móvil |
| Arrastre | Reordenar widgets/splits tiene alternativa sin arrastre (**2.5.7** Dragging Movements) |
| Autenticación | Sin pruebas cognitivas; permitir pegar/gestores de contraseñas (**3.3.8**) — el login es Keycloak: tema accesible |
| Entrada redundante | Formularios multi-paso (import, cierre) no piden datos ya ingresados (**3.3.7**) |
| Ayuda consistente | Ayuda en la misma ubicación en todas las pantallas (**3.2.6**) |
| Formularios | Labels visibles, errores asociados (`aria-describedby`), mensajes en texto, sugerencias de corrección (3.3.1–3.3.3); confirmación/reversión para acciones financieras (3.3.4) |
| Montos para lectores de pantalla | `aria-label` con forma hablada ("menos 245 bolivianos con 30 centavos, gasto") |
| Live regions | Toasts y progreso de import con `aria-live="polite"`; errores críticos `assertive` |
| Movimiento | Respetar `prefers-reduced-motion` (animaciones de gráficos desactivadas) |
| Zoom/reflow | Utilizable a 320 px de ancho y 200 % de zoom sin scroll horizontal (1.4.10), salvo tablas de datos con scroll propio |
| Verificación | axe-core en Playwright (0 violaciones serias), pruebas manuales con NVDA (Windows) y TalkBack |

## 11. Responsive / mobile-first

- Breakpoints de la hoja propia: `40em · 48em · 64em` (640 · 768 · 1024 px con texto de 16 px). Diseño base para 360–414 px.
- Mobile prioriza: quick add, saldo disponible, próximos pagos, lista de transacciones con swipe (categorizar / anular con confirmación).
- Tablas: se desplazan a lo ancho dentro de su región con nombre y foco (`TableRegion`), sin vista apilada (as-built de refine-data-tables: `display: block` en `table`/`tr`/`td` quita los roles de tabla); cabecera fija en las tablas largas (alto máximo propio), columna de identificación fija en la vista previa del import y el cronograma, orden por columna en las tablas comparativas y medidas con `<meter>`. Reportes muestran KPI + gráfico simplificado + "ver tabla".
- Quick add: la página `/transacciones/nueva` con teclado numérico (`inputmode="decimal"`) y monto autoenfocado, alcanzada desde «＋ Registrar» de la barra inferior (as-built de refine-mobile-navigation: no hay *sheet* sobre la página).
- Marco móvil (as-built de refine-mobile-navigation, M-12): `100dvh` en lugar de `100vh`, `viewport-fit=cover` en `generateViewport`, `env(safe-area-inset-*)` en las barras superior e inferior y `scroll-padding-bottom` igual al alto de la barra, para que el foco no quede tapado (WCAG 2.4.11). El teclado virtual y el área segura no se simulan en Playwright: se verifican a mano en un teléfono (tarea 7.6 del change).
- PWA (as-built de add-pwa-install, D504: solo instalable): manifiesto `app/manifest.ts` (`/manifest.webmanifest`, `id`, `start_url` y `scope` `/`, `display: standalone`, `lang: es-BO`, colores del tema claro, atajo «Registrar gasto» a `/transacciones/nueva`), íconos PNG de 192, 512 y adaptable (`public/icons/`) y `app/apple-icon.png` de 180 px, generados desde `src/ui/brand/app-icon.svg` con `apps/web/scripts/generate-app-icons.mjs` (hoy **provisionales**: el diseño definitivo espera al owner), y la sección «Aplicación» de Mis preferencias con el botón «Instalar la aplicación» solo tras `beforeinstallprompt` (Chromium) o, sin aviso y sin estar instalada, el texto fijo de instalación para iPhone y iPad. **Sin service worker** ni funcionamiento sin conexión; la CSP no cambia. Alta de gastos sin conexión (offline queue): change aparte.

## 12. Empty states

Cada pantalla vacía explica **qué es**, **por qué está vacía** y ofrece **una acción primaria**:

| Pantalla | Mensaje | Acción |
|---|---|---|
| Inicio (workspace nuevo) | "Empecemos: agrega tus cuentas y su saldo actual." | Asistente de onboarding (cuentas → saldos iniciales → categorías sugeridas) |
| Transacciones | "Aún no registraste movimientos." | `＋ Registrar gasto` · `Importar extracto` |
| Plan | "Sin presupuesto para octubre." | `Crear desde plantilla` · `Copiar septiembre` |
| Reportes con poca historia | "Necesitas al menos 2 meses de datos para comparar." | Ver mes actual |
| Pronóstico (gate no cumplido) | "Con 4 meses de historia aún no podemos estimar con confianza. Faltan ~2 meses." (15-ml-architecture.md §4) | — |
| Filtros sin resultados | "Ningún movimiento coincide con estos filtros." | `Limpiar filtros` |
| Error de carga | "No pudimos cargar este widget." (widget aislado) | `Reintentar` |

Skeletons para cargas < 1 s; nunca spinner de pantalla completa en el dashboard.

## 13. i18n

- **next-intl** (o equivalente para App Router) con catálogos ICU MessageFormat en `apps/web/messages/{es,en,pt}.json`; plurales y género vía ICU.
- **Español (`es-BO`) primero**; `en` y `pt-BR` en fase posterior (decisión del owner, 2026-10-01) — los catálogos existen desde el primer slice aunque solo `es` esté completo. Locale de idioma (UI) separado de locale de **formato** (números/fechas) y de **moneda base** (preferencias independientes).
- Claves semánticas (`transactions.quickAdd.title`); sin strings hardcodeadas (lint rule).
- Códigos de error de dominio (`PERIOD_CLOSED`) mapeados a mensajes traducidos en el cliente; el `detail` del backend no se muestra tal cual.
- Nombres de categorías de sistema traducibles (clave) vs categorías del usuario (texto libre, no se traducen).
- Pseudo-localización en CI para detectar strings sin traducir y truncamientos (textos en español son ~20–30 % más largos).

## 14. Testing de UI

- Storybook (Could) para componentes con estados (light/dark, montos extremos, 18 decimales, negativos, RTL no requerido).
- Tests unitarios de `formatMoney`/`MoneyInput` con fast-check (round-trip string ↔ display ↔ parse en es-BO).
- Playwright E2E de flujos §4 con TC `TC-UI-*` (o del contexto correspondiente) + axe.
- Visual regression (Could) del dashboard en ambos temas.

## Preguntas abiertas

1. Símbolo para USD: ¿`$us` (convención local) o `US$`? ¿`Bs` o `Bs.` para boliviano?
2. Las 9 preguntas del home (14-reporting.md §9.1) — confirmar redacción y prioridad móvil.
3. ¿Gasto en neutro (propuesto) o en rojo como en muchas apps? (Propuesta: rojo solo para problemas.)
4. ¿Precisión de display de USDT en listas: 2 decimales (propuesto) o 6?
5. ¿PWA instalable en Phase 2 y offline quick-add más adelante?
6. ~~¿Fuente Inter autohospedada?~~ **Cerrada (D505, 2026-11-25):** se usan las fuentes del sistema; no se autohospeda Inter.
7. ¿En qué fase se completan las traducciones `en`/`pt-BR`? (La arquitectura las soporta desde Phase 1.)

## Adjuntos y página de documentos (add-document-attachments)

- **Componente «Adjuntos»** en los detalles de transacción, conversión, préstamo, suscripción, cuenta, importación y cierre de mes: lista (nombre, tamaño, fecha, estado), «Adjuntar un archivo» (calcula el SHA-256 en el navegador, sube directo con `XMLHttpRequest` y muestra el avance en una región `aria-live="polite"` más una barra `progress`), «Descargar» (siempre por el BFF, como adjunto) y «Quitar» con confirmación. Un archivo rechazado muestra su motivo traducido («su contenido no coincide con su tipo», «contiene contenido activo», «está protegido con contraseña»…) y no se adjunta. Un VIEWER solo ve y descarga.
- **Página `/documentos`** (entrada «Documentos» en la navegación): tabla con filtros por propósito, estado, elemento vinculado y archivados; uso de la cuota con barra y texto; archivar, desarchivar y eliminar (con confirmación); aviso de purga de los documentos sin vínculo (30 días) y de los que tienen el contenido pendiente de restaurar. Textos en es/en/pt (`Documents`), tamaños con el locale del workspace.

## Reglas de clasificación (`add-rule-engine`, Phase 6)

Sección «Reglas» de la navegación principal (`/reglas`), con tres pestañas accesibles (flechas, Inicio y Fin):

- **Reglas:** tabla en orden de evaluación con estado (texto + icono), disparadores, resumen de condiciones y acciones, estadísticas («N transacciones clasificadas», última aplicación, «sin aplicaciones en 90 días») y la señal «requiere atención» cuando un destino se archivó. Reordenar se hace con botones subir/bajar con nombre accesible (alternativa de teclado; el arrastre es opcional) y cada movimiento se anuncia en una región `status`. Archivar pide confirmación.
- **Ejecutar sobre el historial:** rango de fechas y modo (completar o reemplazar; el de reemplazo avisa), diff por transacción (campo, valor actual → propuesto, regla y versión), selección de lo aplicable y aplicación por páginas de 500 con progreso; `RULE_DRY_RUN_STALE` pide volver a ejecutar.
- **Cobertura:** cociente «clasificadas por reglas ÷ total» junto a la meta 70 %, con el veredicto en texto, el desglose por origen y por regla.

El editor (`/reglas/nueva`, `/reglas/{id}`) agrupa nombre, prioridad, disparadores, condiciones (grupos de un nivel), acciones y «detener», con vista previa en vivo contra un ejemplo (cada condición «cumplida/no cumplida» con su valor actual) y el historial de versiones. El detalle de la transacción muestra el origen por campo («Supermercado — por la regla Supermercado (v1)», «v1, archivada»), el aviso «pendiente de revisión» con quién lo marcó y la acción de quitar la marca; el listado filtra «Pendientes de revisión»; el formulario de alta ofrece «Aplicar mis reglas de clasificación» (activado por defecto) y «Crear regla desde esta transacción» abre el editor prellenado sin guardar nada. Todo el texto está en `Rules` (es, en y pt), con formato es-BO y sin información solo por color.

## Notificaciones del pronóstico de flujo de caja (`add-cash-flow-forecast`, Phase 7)

- **Preferencia del digest.** En Preferencias → Notificaciones, un selector con etiqueta **Frecuencia del resumen** (Desactivado por omisión, Semanal —lunes 08:00— y Mensual —primer día del periodo financiero, 08:00—) y una nota de que, sin la opción de detalles, el resumen no lleva montos. Se guarda con el resto de las preferencias (`If-Match`, auditoría) y no depende del color.
- **Tipos nuevos en la tabla de canales.** "Riesgo de déficit en el flujo de caja" y "Resumen periódico del inicio (email)", con los mismos canales y el mismo horario de silencio.
- **Riesgo de déficit.** La notificación (crítica si el saldo más bajo es negativo, advertencia si solo queda bajo la reserva) enlaza al calendario `/flujo-de-caja?horizonte=<días>&moneda=<código>`; el detalle ofrece "Ver el calendario de flujo de caja". El email sin opt-in dice solo la moneda y la primera fecha bajo el umbral y enlaza a la notificación en la app autenticada.
- **Plantilla del digest.** Email con una sección por pregunta Q1–Q9 (título y viñetas): cantidades ("3 pagos en los próximos 7 días"), porcentajes ("Tasa de ahorro: 41,5 %"), estados ("Disponible para gastar: positivo") y fechas ("Riesgo de déficit alto en BOB desde el 15/11/2026"); una pregunta sin datos lo dice ("Aún no tienes metas.", sin 0 %); con opt-in suma los montos. Idioma y formato del locale del destinatario (es/en/pt, respaldo en español), enlace al Home y a las preferencias.
## Sugerencias de reglas (`add-rule-suggestions`, Phase 7)

Cuarta pestaña de Reglas («Sugerencias», entre «Reglas» y «Ejecutar sobre el historial»). Se calcula al abrirla (a pedido, nunca en segundo plano) con la ventana de evidencia elegible (30, 90, 180 por omisión o 366 días) y la casilla «Ver también las descartadas».

- **Tarjeta por sugerencia:** el patrón («La descripción contiene «tigo money recarga»» o «La contraparte es Farmacorp»), el tipo y la categoría, el apoyo («4 de 5 transacciones en esa categoría»), la confianza con su nivel en texto e icono (● alta, ◐ media; nunca solo color), el nombre propuesto, la evidencia reciente y los contraejemplos en `<details>` y, si hay conflictos, un aviso con cada regla, la cantidad de transacciones, la prioridad propuesta y el aviso de que no puede quedar antes.
- **Acciones:** «Probar» (vista previa sin efectos: conteos «completaría / ya están en la categoría / tienen otra / no aplicables» y la tabla de transacciones con el resultado y los motivos del dry-run), «Aceptar…» (abre el editor de reglas prellenado con el patrón, el tipo, la categoría, el nombre y la prioridad propuestos; nada se guarda hasta «Guardar regla», que envía `fromSuggestion`), «Descartar» y, en el listado de descartadas, «Restaurar». El VIEWER ve y prueba, pero no acepta ni descarta.
- **Aceptar → aplicar:** tras guardar, el editor vuelve a `/reglas?apply=<ruleId>` con «Ejecutar sobre el historial» abierta solo para esa regla (ventana de 180 días): el dry-run muestra qué cambiaría y se aplica como edición masiva auditada. Crear la regla no reclasifica nada.
- Textos armados desde códigos y datos en es/en/pt, fechas y montos en es-BO, regiones con nombre accesible y sin violaciones serias de axe.

## Reportes (`add-financial-reports`, Phase 7)

- **Rutas.** `/reportes` (catálogo de los 16 reportes con estado: disponible, parcial con enlace a su vista, planificado sin cifras) y `/reportes/<slug>` por reporte (`ingresos-gastos`, `presupuesto-vs-real`, `gastos-por-categoria`, `flujo-de-caja`, `patrimonio`, `historial-de-saldo`). Entrada "Reportes" en la navegación principal.
- **Barra de filtros común.** Rango, agrupación, comparación (con rango personalizado y normalización por día), promedio móvil, moneda de reporte, valoración de los flujos y filtros de cuentas, monedas, categorías, etiquetas y contrapartes. El estado vive en la URL (compartible); aplicar no recarga la página.
- **Gráficos SVG propios** (sin dependencia nueva, D368): barras agrupadas, línea y escalón, cada uno con título, descripción y la **tabla de datos equivalente** (NFR-USAB-105). Series distinguidas por relleno sólido o rayado y por marcadores (hueco = incompleto o conciliado), nunca solo por color.
- **Variación.** Texto con signo, porcentaje o "nuevo" e icono (▲ ▼ ■ ●); el color (gasto sube = alerta, ingreso sube = favorable) es un refuerzo. Una cifra incompleta lista los montos sin tasa; nunca se estima.
- **Bloque "Cómo se convirtió".** Política, moneda de reporte, ventana de vigencia de tasas y cada tasa usada con tipo, fuente y fecha.
- **Panel de drill-down.** Al tocar una cifra se abre un panel lateral (columna aparte en escritorio, bajo el reporte en móvil) con las filas paginadas, los totales de toda la celda, el enlace a la transacción (o al historial de saldo de la cuenta) y "Exportar CSV". En móvil el reporte es de una columna y las tablas se desplazan en una región enfocable con nombre.
- **Home.** El gasto del mes enlaza al reporte de ingresos y gastos con la misma comparación a la fecha, el mismo rango y la misma moneda de reporte (Q7).

## Flujo de caja y Home (`add-cash-flow-forecast`, Phase 7)

- **Vista `/flujo-de-caja`.** Selector 7/30/60/90 días; por moneda, el gráfico de línea del saldo esperado con la reserva mínima como umbral, la serie con el gasto planificado y el peor caso sin ingresos; cada serie tiene una **tabla accesible equivalente**. Eventos por día con su certeza (conocido, estimado, esperado) y los vencidos marcados; cuentas con su saldo más bajo; cobertura incompleta, consolidado con tasas y atribuciones, y sugerencias de conversión (aproximadas, nunca ejecutan nada). Los montos usan el formato es-BO y las fechas la zona America/La_Paz.
- **Tarjeta Q8.** Además de los pagos de 7 días, el saldo más bajo esperado con su fecha o el riesgo más alto, con enlace al calendario; sin cuentas líquidas no muestra saldo ni riesgo.
- **Tarjeta Q5.** Muestra el horizonte usado, el término de esenciales cuando está activo y los avisos de categorías sin plan o sin línea. **Q7** muestra la variación por categoría (valor, % y sentido favorable o desfavorable).
- **Ajustes del disponible.** El OWNER edita el modo de horizonte, los esenciales y sus categorías; los demás miembros los leen.

## Nota as-built: `add-expense-forecasts` (Phase 8, 2026-11-13)

- **Vista `/pronosticos`** (Planificación → entrada propia «Pronósticos»). Selector de serie (totales, grupos, categorías y «otras») y de horizonte 1/3/6/12 (3 por omisión); la URL refleja `?horizonte=` y `?serie=`. Para la serie elegida: confianza con texto e icono (no solo color), modelo con versión y cómo se eligió, instante de generación, aviso de no asesoría (arriba y al pie), aviso de desactualizado y de datos insuficientes por serie (periodos que faltan, estimación simple marcada, enlace a las transacciones). Titular «Esperado: ~Bs … · Rango probable: Bs … – Bs … (80 %)»; gráfico SVG propio (D368, sin dependencia nueva) con el esperado y la banda del 80 % y tabla accesible equivalente con selección de periodo; detalle con el rango del 95 %, conocidos aparte de la banda variable (con el monto original y la tasa de hoy cuando están en otra moneda) y bloque «¿Por qué?» con los motivos. «Actualizar pronóstico» solo para OWNER y EDITOR (sondea la corrida hasta que termina). Pendiente: la historia numérica en el gráfico (la API no la expone todavía; se muestra el tramo y la cantidad de periodos).
- **Estado del servicio de pronósticos** (`add-ml-forecasting-service` 7.1, 2026-11-13). Panel arriba de `/pronosticos`, visible para cualquier miembro y en todos los estados: si la función está habilitada en la instalación, la última corrida con su estado (en cola, en curso, completada, sin datos suficientes, fallida, reemplazada) y su instante en La Paz, y el motivo si falló (servicio no disponible, rechazó la solicitud, tiempo agotado o respuesta inválida). Con el servicio caído la vista conserva el último pronóstico con el aviso de desactualizado. No hay sección «Estado» en Ajustes: el panel vive donde el usuario mira el pronóstico.
- **Precisión del pronóstico** (`add-forecast-accuracy`, 2026-12-03). En `/pronosticos`, la tarjeta de la serie suma «Qué tan bien acertó»: «Me equivoco en promedio Bs …» y el porcentaje de reales dentro del rango del 80 % (D439), con sesgo y MASE en «Más detalle», el aviso de pérdida de precisión con texto (D441; sin notificación) y el enlace al reporte. Reporte 16 en `/reportes/pronostico-vs-real`: selector de serie y de periodos hacia adelante (1, 2, 3, 6, 12; la URL refleja `?serie=` y `?horizonte=`), indicadores, gráfico SVG propio con el real (rombos), el esperado y la banda del 80 %, tabla accesible con error con signo y «Dentro del rango», exportación CSV y detalle del periodo (reporte de gastos por categoría del mes). Sin periodos evaluados indica el primero y desde cuándo; sin ninguna corrida completada, que todavía no hay un pronóstico que evaluar; con la función deshabilitada lo explica, sin cifras. i18n es/en/pt (`ForecastAccuracy`).

## Nota as-built: `add-predicted-cash-flow-band` (Phase 8, 2026-11-13)

- **Calendario `/flujo-de-caja`.** Por moneda, el gráfico agrega el **área entre el gasto alto y el bajo** (rango del 80 %) y la **línea punteada del gasto esperado**, con su leyenda («Rango del gasto variable predicho (80 %)», «Con el gasto variable esperado»); la serie principal y la del plan no cambian. Bajo el riesgo de los pagos conocidos aparece la tarjeta «Con tu gasto variable predicho» con la probabilidad de déficit (probable, posible o improbable, con icono y texto, no solo color), la primera fecha bajo el umbral, los saldos más bajos con gasto esperado y alto y la explicación: «el gasto alto es el límite superior del intervalo del 80 %; posible ≈ 1 de cada 10 o más; probable ≈ 1 de cada 2 o más; no cambia el riesgo de los pagos conocidos». Sin banda se dice el motivo; un pronóstico desactualizado lo avisa. La tabla equivalente suma las columnas «Con gasto esperado», «Con gasto alto» y «Con gasto bajo». Con la serie de una sola cuenta no se dibuja la banda (es por moneda).
- **Tarjeta Q3.** Junto al gasto del periodo: «Esperado: ~… · Rango probable: … a … (80 %)» (FR-FORECAST-004); sin pronóstico del periodo la tarjeta no cambia.
- **Tarjeta Q8.** En una línea aparte del riesgo de los pagos conocidos: «Si tu gasto variable es alto: déficit posible en BOB el 14/12/2026» (o «probable» / «improbable»), con el enlace al calendario.

## Nota as-built: `refine-perceived-performance` (L7, 2026-11-27)

- **Transiciones en el mismo documento (M-28).** `withViewTransition(update, { view })` en `src/ui/common/motion.ts` envuelve la actualización en `document.startViewTransition()` (con `flushSync` dentro del callback) solo si el navegador la admite y `prefers-reduced-motion: no-preference`; en cualquier otro caso (sin soporte, movimiento reducido, vista en `VIEW_TRANSITION_EXCLUDED`) actualiza al instante. `useSwapTransition(view)` hace lo mismo para el cambio de contenido que trae una consulta (la primera carga de la pantalla no se anima). Se usa en el componente común de pestañas y al aplicar un filtro o un periodo: Transacciones, vista previa del import, Reportes y Presupuestos. Fundido de 200 ms (`::view-transition-group(*)` en `globals.css`, dentro de `no-preference`), sin `view-transition-name` por elemento. El foco no se mueve. `VIEW_TRANSITION_EXCLUDED` está vacía: con transiciones activas y 2 000 filas la mediana de tres corridas locales de INP no pasó de 200 ms en ningún flujo.
- **Transición entre documentos (M-29, D521 y D522).** `@media (prefers-reduced-motion: no-preference) { @view-transition { navigation: auto; } }` en `app/globals.css`: al cambiar de sección (navegación por documento) los navegadores con soporte (Chrome y Edge 126, Safari 18.2) hacen el fundido por defecto; sin soporte o con movimiento reducido la navegación es la de siempre. Sin script ni cambio de CSP.
- **Consultas en pausa (M-31).** `createVisiblePoller({ intervalMs, run, doc })` (`src/ui/common/polling.ts`): no consulta con `document.hidden`, consulta de inmediato en `visibilitychange` y no solapa consultas. Lo usan la persistencia del import, las conexiones de importación, la corrida de pronósticos (cuenta cada consulta como intento y se corta al salir de la pantalla), los datos de demostración y la exportación e importación del workspace. El contador de notificaciones y el de Recurrentes ya pausaban por su cuenta. Las consultas de fondo (contadores) usan `get(path, { background: true })`: `priority: 'low'` en `fetch` (se ignora sin soporte).
- **Explicaciones accesibles (M-09).** `InfoTip` (`src/ui/common/InfoTip.tsx`): botón con `popovertarget` hacia un `<span popover="auto">`; abre con clic, toque, Enter y Espacio, Escape cierra y devuelve el foco. El objetivo táctil es de 24 × 24 px como mínimo. Sin soporte de `popover` el texto queda visible junto al botón (ninguna regla lo oculta fuera de `:popover-open`). De los 75 `title=` de los componentes, 68 son props de componentes propios (texto visible: diálogos, secciones, gráficos) y 7 eran atributos del DOM: 5 pasaron a `InfoTip` (conciliada sin extracto, no adoptable del catálogo, observación de una conversión, derivada del recorrido, motivo de un gasto atípico) y 2 se borraron por redundantes (riesgo de presupuesto y celda de la tabla manual de comparación, cuyo texto ya está visible). `src/ui/common/title-attr.test.ts` falla con un `title=` de un elemento del DOM sin la marca `title-ok: <motivo>`; hoy no hay excepciones.
- **Legibilidad (M-23).** `text-wrap: balance` en `h1-h3`, `pretty` en `p, li` (sin soporte no cambia nada) y `.pf-help` (`display: block; max-inline-size: 70ch`) en la ayuda de los campos y del tema.
- **Tamaño de texto del sistema (M-24).** Todas las media queries de ancho en `em` (40em, 48em, 64em, 30em; rangos `width < …` para los cortes «menor que»); los `white-space: nowrap` de bloques de texto se quitaron (quedan en montos, fechas, códigos, la marca y los textos solo para lectores). La prueba del 200 % usa `Page.setFontSizes` de CDP (fuente estándar en 32 px).
- **Campos que crecen (M-05).** `@supports (field-sizing: content) { textarea { field-sizing: content; min-block-size: 3lh; max-block-size: 12lh } }`. El motivo de la anulación de una transacción pasó de `<input>` a `<textarea>` (3 filas, 500 caracteres) para poder escribir varias líneas.
- **Medición.** `tests/e2e/specs/inp.spec.ts` mide los cuatro flujos con las transiciones activas y los repite con la CPU ×4 en un segundo usuario (`PF_INP_SLOW=0` omite la segunda pasada); el informe tiene las dos columnas y no falla por el valor.
- **Vista previa del import con 2 000 filas (change 87, D524).** `PreviewRow` (`src/ui/imports/PreviewTable.tsx`) es un componente memorizado cuyas propiedades son la fila, el formato, el estado del import, el permiso, `busy` (solo la fila que se guarda) y el detalle extra; `ReviewStep` le pasa un manejador estable (`onDecide`, que encola las decisiones seguidas con la versión que dejó la anterior) y actualiza las filas por id sin recrear las demás. Al filtrar o recargar, la tabla no se desmonta: se ve la lista anterior entera (`aria-busy` y un aviso solo para lectores) hasta que llega la nueva. Con la CPU ×4: abrir fila 248 ms y filtrar 56 ms de mediana (objetivo 500 ms); el informe de `inp.spec.ts` marca si se cumple el objetivo con la CPU ×4 sin fallar la suite.
