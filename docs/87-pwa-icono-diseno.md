# 87. Ícono de la aplicación instalable: diseño

> Change `add-pwa-install`, tareas 5.2 y 5.3. Responde la pregunta 1 de [docs/85](85-ui-lotes-l6-l7-questions.md) con la opción (A), adoptada por el owner el 2026-11-29: monograma sobre el color primario, diseñado por el agente `ui-ux`. El owner aprueba la captura en el PR. El número 86 queda para el documento de decisiones de docs/85.

## 1. Monograma: «PF»

- **Letras:** «PF», las dos primeras de PFOS (`short_name` del manifiesto).
- **Por qué dos letras y no cuatro:** «PFOS» a 48 px deja cada letra en unos 7 px de ancho y la «O» se cierra. Con dos letras el trazo mide unos 4 px a 48 px y las contraformas, 3 px o más.
- **Por qué no un símbolo** (moneda, gráfico, billetera): un símbolo no identifica el producto, y los de moneda (Bs, $) remiten a una sola divisa en una app que maneja varias. El monograma tampoco depende del idioma: sirve igual en es, en y pt.
- **Forma:** sans geométrica de peso negro, con terminales rectos y la panza de la «P» semicircular. Está dibujada con contornos (`path`) y no con `<text>`, así el render no depende de las fuentes instaladas en la máquina que genera los PNG. No es una marca de terceros ni una tipografía con licencia.

## 2. Geometría

La grilla es de 512 × 512 unidades, con un módulo de 4 y un trazo `S = 44`.

| Elemento | Coordenadas | Nota |
|---|---|---|
| Fondo | 0..512 × 0..512 | A sangre y opaco |
| Caja del monograma | x 128..384, y 144..368 (256 × 224) | Centrada en (256, 256) |
| «P» | asta x 128..172; panza y 144..292, borde exterior x 256 (radio 74) | Contraforma de 40 × 60 (y 188..248) |
| Separación P–F | x 256..288 (32) | 3 px a 48 px: las letras no se tocan |
| «F» | asta x 288..332; brazo superior hasta x 384 (y 144..188); brazo medio hasta x 368 (y 248..292) | El brazo medio se alinea con la base de la panza de la «P» |

- **Márgenes:** 128 a los lados y 144 arriba y abajo, de 25 % a 28 % del lado.
- **Zona segura (maskable):** es un círculo central de radio 204,8 (80 % del lado). El punto más lejano del monograma, sus esquinas, queda a 170 del centro, el 83 % del radio seguro. Sobrevive a las máscaras circular, squircle y redondeada de Android sin recortes.
- **Lectura a 48 px:** el factor de escala es 0,094. El trazo queda en 4,1 px, la contraforma de la «P» en 3,8 × 5,6 px y la altura del monograma en 21 px. Verificado en la captura de 48 px.

## 3. Colores

| Rol | Token (tema claro) | Hex |
|---|---|---|
| Fondo | `--pf-primary` | `#1d4ed8` |
| Monograma | `--pf-primary-fg` | `#ffffff` |

- **Contraste del monograma sobre el fondo:** 6,70:1, que supera el 3:1 pedido y también el 4,5:1 del texto.
- **Por qué los colores del tema claro:** el ícono es un mapa de bits único y el sistema no lo cambia con el tema. El azul `#1d4ed8` es el color de acción de la app y se distingue sobre fondos de inicio claros (6,70:1 contra `#ffffff`). Sobre el fondo oscuro de la app (`#0b0f14`) el borde del ícono queda en 2,87:1. Es el contorno de un ícono y no un texto ni un control, y el monograma blanco sigue en 6,70:1, así que el ícono se reconoce igual (ver la hoja de revisión). No se hace una variante oscura: el manifiesto no la admite de forma portable.
- **Sin colores nuevos:** el SVG usa los dos valores literales de los tokens existentes.

## 4. Variantes

Hay una sola fuente, `apps/web/src/ui/brand/app-icon.svg`, y el script `apps/web/scripts/generate-app-icons.mjs` la renderiza a cada tamaño sin cambios de diseño.

| Archivo | Tamaño | Propósito | Cómo cumple |
|---|---|---|---|
| `public/icons/icon-192.png` | 192 | `any` | Cuadrado a sangre |
| `public/icons/icon-512.png` | 512 | `any` | Ídem |
| `public/icons/icon-maskable-512.png` | 512 | `maskable` | Fondo a sangre y monograma dentro del círculo del 80 % |
| `app/apple-icon.png` | 180 | apple-touch-icon | Opaco, sin transparencia. iOS redondea las esquinas y el monograma queda lejos del borde |

El `any` y el `maskable` comparten la imagen. Como el fondo es a sangre, Chrome de escritorio muestra un cuadrado azul, que es aceptable. Si en el futuro se quiere un `any` con esquinas redondeadas y transparencia, basta con un segundo SVG, sin tocar este diseño.

## 5. Verificación

- Los PNG se regeneraron con `node apps/web/scripts/generate-app-icons.mjs`, con `NODE_PATH` apuntando al `tests/e2e/node_modules` del checkout principal porque el worktree no tiene dependencias instaladas.
- La revisión visual se hizo a 48, 96, 180, 192 y 512 px, en cuadrado, círculo y squircle, sobre fondo claro (`#ffffff`) y oscuro (`#0b0f14`), con la zona segura superpuesta. Las capturas van adjuntas al PR.
- El contraste se calculó con la fórmula de luminancia relativa de WCAG 2.x.

## 6. Supuestos

- No se probó en un dispositivo real. El recorte de Android y el redondeo de iOS se simularon con máscaras CSS, y la prueba en el teléfono queda en TC-PLATFORM-PWA-013.
- Se supone que no existe una marca registrada «PF» en conflicto en el ámbito de uso de la app, que es personal. No se verificó.
