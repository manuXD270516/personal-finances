# transactions/transaction-recording Specification

## Purpose
Define cómo el usuario registra, consulta, edita y anula ingresos, gastos, reembolsos y ajustes en una sola moneda por cuenta, con un ciclo de estados explícito y una traducción automática y balanceada al ledger interno, sin que el usuario vea débitos ni créditos.

## Requirements

### Requirement: Registro de un ingreso
El sistema DEBE (MUST) registrar un ingreso sobre una cuenta del usuario de modo que, al quedar posteado, aumente el saldo de esa cuenta por el monto exacto y quede reconocido como ingreso en la categoría de sus splits.
Trace: FR-TRANSACTIONS-001, FR-TRANSACTIONS-007 · Priority: Must

#### Scenario: Salario depositado en el banco
- **CUANDO** el usuario registra un ingreso posteado de 8000.00 BOB en "Bank A" (saldo 1000.00 BOB) con categoría "Salary" y fecha 2026-03-01
- **ENTONCES** el saldo de "Bank A" es 9000.00 BOB
- **Y** el ingreso del mes de marzo de 2026 en "Salary" es 8000.00 BOB
- **Y** el asiento generado cuadra en BOB (suma de postings 0.00 BOB)

### Requirement: Registro de un gasto
El sistema DEBE (MUST) registrar un gasto sobre una cuenta del usuario de modo que, al quedar posteado, disminuya el saldo presentado de la cuenta por el monto exacto y quede reconocido como gasto en la categoría de sus splits.
Trace: FR-TRANSACTIONS-001, FR-TRANSACTIONS-007 · Priority: Must

#### Scenario: Gasto de supermercado desde el banco
- **CUANDO** el usuario registra un gasto posteado de 150.00 BOB en "Bank A" (saldo 1000.00 BOB) con categoría "Groceries" y fecha 2026-03-10
- **ENTONCES** el saldo de "Bank A" es 850.00 BOB
- **Y** el gasto de marzo de 2026 en "Groceries" es 150.00 BOB

#### Scenario: Gasto con tarjeta de crédito aumenta la deuda
- **CUANDO** el usuario registra un gasto posteado de 350.00 BOB en "Credit Card" (deuda 0.00 BOB) con categoría "Household"
- **ENTONCES** la deuda presentada de "Credit Card" es 350.00 BOB
- **Y** el gasto en "Household" aumenta en 350.00 BOB

### Requirement: Datos de la transacción
El sistema DEBE (MUST) aceptar, persistir y devolver para cada transacción: fecha de negocio, fecha de posteo bancaria opcional, descripción, contraparte opcional, monto con moneda, cuenta, splits con categoría, tags y valores de custom fields de transacción, notas, estado, origen (`manual`, `import`, `recurring`, `system`) y referencia externa opcional (origen + identificador).
Trace: FR-TRANSACTIONS-002, FR-TRANSACTIONS-003, FR-TRANSACTIONS-026 · Priority: Must

#### Scenario: Ida y vuelta de todos los campos
- **CUANDO** el usuario registra un gasto de 45.90 BOB en "Bank A" con fecha de negocio 2026-03-10, fecha de posteo 2026-03-11, descripción "Compra semanal", contraparte "Supermercado Demo", notas "con factura", un split "Groceries" con tag "familia" y referencia externa ("bank-csv", "TX-998")
- **ENTONCES** al consultarla se devuelven exactamente esos valores, el monto 45.90 BOB y el origen `manual`

#### Scenario: Ida y vuelta con custom fields
- **CUANDO** existen los custom fields de transacción "centro_costo" (`SELECT`) y "factura" (`TEXT`) y el usuario registra un gasto de 45.90 BOB con un split "Groceries" con "centro_costo" = "casa" y "factura" = "F-001234"
- **ENTONCES** al consultarlo el split devuelve exactamente "centro_costo" = "casa" y "factura" = "F-001234"

### Requirement: Medio de pago de la transacción
Toda transacción DEBE (MUST) admitir un medio de pago opcional entre `CASH`, `QR`, `DEBIT_CARD`, `CREDIT_CARD`, `BANK_TRANSFER`, `DIGITAL_WALLET` y `OTHER`, que se persiste, se devuelve, permite filtrar y NO DEBE (MUST NOT) alterar los asientos del ledger ni los saldos.
Trace: FR-TRANSACTIONS-034 · Priority: Must

#### Scenario: Mismo gasto con distinto medio de pago
- **CUANDO** el usuario registra dos gastos de 45.90 BOB en "Bank A" en "Groceries", uno con medio de pago `QR` y otro con `DEBIT_CARD`
- **ENTONCES** ambos debitan 45.90 BOB de "Bank A" con asientos idénticos salvo la referencia a su transacción
- **Y** filtrar por medio de pago `QR` devuelve solo el primero

#### Scenario: Medio de pago ausente
- **CUANDO** el usuario registra un gasto de 20.00 BOB en "Cash" sin indicar medio de pago
- **ENTONCES** la transacción se registra con medio de pago vacío y el saldo de "Cash" baja 20.00 BOB

### Requirement: Pagos y cobros con QR
Una compra pagada con QR DEBE (MUST) registrarse como gasto que debita la cuenta de origen del pago QR, y un cobro recibido por QR DEBE (MUST) registrarse como ingreso en la cuenta que recibe el dinero; en ambos casos con medio de pago `QR` y contraparte opcional del comercio o pagador.
Trace: FR-TRANSACTIONS-035 · Priority: Must

#### Scenario: Compra en comercio pagada con QR
- **CUANDO** "Bank A" tiene 1000.00 BOB y el usuario paga 85.50 BOB con QR al comercio "Farmacia Demo" en "Health" el 2026-03-12
- **ENTONCES** el saldo de "Bank A" es 914.50 BOB, el gasto de marzo en "Health" aumenta 85.50 BOB y la transacción tiene medio de pago `QR` y contraparte "Farmacia Demo"

#### Scenario: Cobro recibido por QR
- **CUANDO** "Bank A" tiene 1000.00 BOB y el usuario recibe 300.00 BOB por QR de "Cliente Demo" como "Freelance" el 2026-03-14
- **ENTONCES** el saldo de "Bank A" es 1300.00 BOB, el ingreso de marzo en "Freelance" aumenta 300.00 BOB y la transacción tiene medio de pago `QR`

### Requirement: Fecha de negocio y fecha de posteo
El sistema DEBE (MUST) contabilizar cada transacción en la fecha de negocio indicada por el usuario; la fecha de posteo bancaria es informativa y NO DEBE (MUST NOT) alterar la fecha del asiento ni los saldos a una fecha.
Trace: FR-TRANSACTIONS-002, FR-LEDGER-009 · Priority: Must

#### Scenario: Gasto de fin de mes posteado por el banco al mes siguiente
- **CUANDO** el usuario registra un gasto posteado de 200.00 BOB en "Bank A" (saldo 1000.00 BOB) con fecha de negocio 2026-03-31 y fecha de posteo 2026-04-02
- **ENTONCES** el saldo de "Bank A" al 2026-03-31 es 800.00 BOB
- **Y** el gasto cuenta en marzo de 2026 y no en abril de 2026

### Requirement: Moneda de la transacción igual a la moneda de la cuenta
El sistema DEBE (MUST) rechazar con `CURRENCY_MISMATCH` un ingreso, gasto, reembolso o ajuste cuya moneda difiera de la moneda de la cuenta; los movimientos entre monedas DEBEN (MUST) registrarse como conversión.
Trace: FR-TRANSACTIONS-004 · Priority: Must

#### Scenario: Gasto en bolivianos sobre una cuenta en dólares
- **CUANDO** el usuario registra un gasto de 50.00 BOB en "USD Savings" (USD, saldo 500.00 USD)
- **ENTONCES** se rechaza con el código `CURRENCY_MISMATCH`
- **Y** el saldo de "USD Savings" sigue en 500.00 USD y no se persiste ninguna transacción

### Requirement: Escala del monto según la moneda
El sistema DEBE (MUST) recibir los montos como decimal en texto y rechazar con `AMOUNT_SCALE_EXCEEDED` cualquier monto con más decimales que la escala de su moneda, sin redondearlo en silencio.
Trace: FR-TRANSACTIONS-005, NFR-DATA-001 · Priority: Must

#### Scenario: Tres decimales en bolivianos
- **CUANDO** el usuario registra un gasto de 10.555 BOB en "Bank A"
- **ENTONCES** se rechaza con el código `AMOUNT_SCALE_EXCEEDED` señalando el campo del monto

#### Scenario: Seis decimales en USDT son válidos
- **CUANDO** el usuario registra un gasto de 1.234567 USDT en "USDT Wallet" (saldo 100.000000 USDT)
- **ENTONCES** se registra y el saldo de "USDT Wallet" es 98.765433 USDT

### Requirement: Monto positivo obligatorio
El sistema DEBE (MUST) exigir un monto estrictamente positivo en ingresos, gastos, reembolsos y ajustes (la dirección la da el tipo) y rechazar montos cero o negativos con `AMOUNT_NOT_POSITIVE`.
Trace: FR-TRANSACTIONS-005, INV-005 · Priority: Must

#### Scenario: Gasto en cero
- **CUANDO** el usuario registra un gasto de 0.00 BOB en "Bank A"
- **ENTONCES** se rechaza con el código `AMOUNT_NOT_POSITIVE` y no se persiste nada

### Requirement: Estados y transiciones válidas
El sistema DEBE (MUST) manejar los estados `pending`, `posted`, `cleared`, `reconciled` y `void` permitiendo solo pending→posted, posted→cleared, cleared→posted, cleared→reconciled, reconciled→cleared (des-reconciliación explícita) y pending/posted/cleared→void; toda otra transición DEBE (MUST) rechazarse con `INVALID_STATUS_TRANSITION`.
Trace: FR-TRANSACTIONS-006 · Priority: Must

#### Scenario: Una transacción posteada no vuelve a pendiente
- **CUANDO** el usuario intenta pasar a `pending` un gasto posteado de 60.00 BOB
- **ENTONCES** se rechaza con el código `INVALID_STATUS_TRANSITION` y el estado sigue `posted`

#### Scenario: Una transacción anulada es terminal
- **CUANDO** el usuario intenta postear un gasto anulado de 60.00 BOB
- **ENTONCES** se rechaza con el código `INVALID_STATUS_TRANSITION`

### Requirement: Transacción pendiente sin asiento
Una transacción `pending` NO DEBE (MUST NOT) tener asiento en el ledger ni alterar el saldo contable; al pasar a `posted` el sistema DEBE (MUST) crear exactamente un asiento con su fecha de negocio.
Trace: FR-TRANSACTIONS-006, FR-TRANSACTIONS-007, FR-LEDGER-006, INV-023 · Priority: Must

#### Scenario: Gasto pendiente luego posteado
- **CUANDO** el usuario registra un gasto pendiente de 80.00 BOB en "Bank A" (saldo contable 1000.00 BOB)
- **ENTONCES** no existe asiento para el gasto y el saldo contable sigue en 1000.00 BOB
- **Y** al postearlo existe exactamente un asiento activo y el saldo contable es 920.00 BOB

### Requirement: Posteo atómico con asiento, auditoría y evento
Al quedar posteada una transacción, el sistema DEBE (MUST) persistir en una única transacción de base de datos la transacción, su asiento balanceado, el registro de auditoría y los eventos `transactions.TransactionCreated.v1` (si es nueva) y `transactions.TransactionPosted.v1`; si cualquiera falla, nada DEBE (MUST) persistir.
Trace: FR-TRANSACTIONS-007, FR-AUDIT-001, INV-004, INV-029 · Priority: Must

#### Scenario: Todo o nada al registrar un gasto
- **CUANDO** el usuario registra un gasto posteado de 75.00 BOB en "Bank A" (saldo 1000.00 BOB)
- **ENTONCES** existen juntos la transacción, un asiento con postings que suman 0.00 BOB, un registro de auditoría y los eventos de transacción creada y posteada
- **Y** si la escritura del asiento falla, no existe ninguno de ellos y el saldo sigue en 1000.00 BOB

### Requirement: Edición financiera de una transacción posteada
Editar monto, fecha, cuenta o montos de splits de una transacción posteada o cleared DEBE (MUST) generar un asiento de reversa del asiento activo más un asiento nuevo, incrementar la revisión y la versión, auditar el diff antes/después y dejar la transacción en `posted`; el asiento original NO DEBE (MUST NOT) modificarse.
Trace: FR-TRANSACTIONS-008, FR-LEDGER-005, INV-007, INV-008, INV-023 · Priority: Must

#### Scenario: Corregir el monto de un gasto
- **CUANDO** el usuario cambia de 120.00 BOB a 102.00 BOB un gasto posteado en "Bank A" (saldo 1000.00 BOB antes del gasto)
- **ENTONCES** existen el asiento original sin cambios, su reversa y un asiento nuevo de 102.00 BOB
- **Y** el saldo de "Bank A" es 898.00 BOB y la versión de la transacción aumenta en 1

#### Scenario: Editar el monto de una transacción cleared la devuelve a posted
- **CUANDO** el usuario cambia de 60.00 BOB a 65.00 BOB un gasto en estado `cleared`
- **ENTONCES** la transacción queda en `posted` con un asiento activo de 65.00 BOB

### Requirement: Edición de datos descriptivos sin impacto en el ledger
Editar solo descripción, notas, contraparte o tags de una transacción DEBE (MUST) actualizarla y auditar el diff sin crear, modificar ni revertir asientos.
Trace: FR-TRANSACTIONS-008, INV-033 · Priority: Must

#### Scenario: Cambiar la contraparte de un gasto
- **CUANDO** el usuario cambia la contraparte y la descripción de un gasto posteado de 150.00 BOB
- **ENTONCES** el número de asientos y el saldo de la cuenta no cambian
- **Y** el historial registra los valores anterior y nuevo

### Requirement: Bloqueo optimista en la edición
Toda edición, cambio de estado o anulación DEBE (MUST) indicar la versión esperada de la transacción; si falta DEBE (MUST) rechazarse con `PRECONDITION_REQUIRED` y si no coincide con la vigente DEBE (MUST) rechazarse con `PRECONDITION_FAILED` sin aplicar cambios.
Trace: FR-TRANSACTIONS-011, NFR-DATA-014 · Priority: Must

#### Scenario: Dos ediciones con la misma versión
- **CUANDO** dos ediciones de un gasto de 120.00 BOB en versión 1 se envían, la primera cambia el monto a 102.00 BOB y la segunda a 110.00 BOB, ambas con versión esperada 1
- **ENTONCES** la primera se aplica y la segunda se rechaza con `PRECONDITION_FAILED`
- **Y** el monto vigente es 102.00 BOB

### Requirement: Anulación de transacciones
Anular una transacción `pending`, `posted` o `cleared` DEBE (MUST) dejarla en `void` con motivo y consultable; si tenía asiento activo, el sistema DEBE (MUST) crear su reversa enlazada sin borrar ni modificar el original. No existe borrado físico.
Trace: FR-TRANSACTIONS-009, FR-LEDGER-005, INV-008, INV-023 · Priority: Must

#### Scenario: Anular un gasto posteado
- **CUANDO** el usuario anula con motivo "registrado por error" un gasto posteado de 60.00 BOB en "Bank A" (saldo 940.00 BOB)
- **ENTONCES** la transacción queda `void`, existe una reversa del asiento original y el saldo de "Bank A" es 1000.00 BOB
- **Y** se publica el evento de transacción anulada

#### Scenario: Anular un gasto pendiente
- **CUANDO** el usuario anula un gasto pendiente de 80.00 BOB
- **ENTONCES** la transacción queda `void` y no se crea ningún asiento

#### Scenario: Anular dos veces
- **CUANDO** el usuario anula una transacción ya anulada
- **ENTONCES** se rechaza con el código `INVALID_STATUS_TRANSITION`

### Requirement: Creación idempotente de transacciones
Toda solicitud que crea una transacción DEBE (MUST) incluir una clave de idempotencia; repetirla con la misma clave y el mismo contenido DEBE (MUST) devolver el resultado original sin efectos duplicados, y con contenido distinto DEBE (MUST) rechazarse con `IDEMPOTENCY_KEY_REUSED`.
Trace: FR-TRANSACTIONS-010, NFR-REL-007, INV-027 · Priority: Must

#### Scenario: Reintento de red al registrar un gasto
- **CUANDO** el cliente envía dos veces la creación de un gasto de 75.00 BOB en "Bank A" con la misma clave de idempotencia
- **ENTONCES** ambas respuestas contienen el mismo identificador de transacción
- **Y** existe una sola transacción y el saldo de "Bank A" baja una sola vez a 925.00 BOB

### Requirement: Reembolsos
Un reembolso DEBE (MUST) aumentar el saldo de la cuenta y reducir el gasto de la categoría indicada (la del gasto original), sin contarse como ingreso, y PUEDE vincularse a la transacción original.
Trace: FR-TRANSACTIONS-016, FR-TRANSACTIONS-001 · Priority: Must

#### Scenario: Devolución parcial de una compra
- **CUANDO** existe un gasto de 200.00 BOB en "Groceries" del 2026-03-05 en "Bank A" (saldo 800.00 BOB) y el usuario registra un reembolso vinculado de 50.00 BOB en "Groceries" el 2026-03-12
- **ENTONCES** el gasto neto de "Groceries" en marzo de 2026 es 150.00 BOB
- **Y** los ingresos de marzo no cambian y el saldo de "Bank A" es 850.00 BOB

### Requirement: Reembolso que excede el original
Si el total reembolsado vinculado a un gasto superaría su monto, el sistema DEBE (MUST) rechazarlo con `REFUND_EXCEEDS_ORIGINAL` salvo confirmación explícita del usuario en la misma solicitud.
Trace: FR-TRANSACTIONS-016 · Priority: Must

#### Scenario: Segundo reembolso que supera la compra
- **CUANDO** un gasto de 200.00 BOB ya tiene un reembolso vinculado de 150.00 BOB y el usuario registra otro reembolso vinculado de 60.00 BOB sin confirmar
- **ENTONCES** se rechaza con el código `REFUND_EXCEEDS_ORIGINAL`
- **Y** con confirmación explícita el reembolso se registra y el gasto neto de la categoría queda en -10.00 BOB

### Requirement: Ajustes de saldo
Un ajuste DEBE (MUST) exigir un motivo y una dirección (aumento o disminución del saldo presentado), contabilizarse contra la cuenta de ajustes de patrimonio de la moneda sin afectar ingresos ni gastos, y quedar identificado como ajuste en consultas y reportes.
Trace: FR-TRANSACTIONS-017, FR-ACCOUNTS-006 · Priority: Must

#### Scenario: Ajuste por diferencia con el extracto
- **CUANDO** el usuario registra en "Bank A" (saldo 1250.00 BOB) un ajuste de disminución de 15.44 BOB con motivo "diferencia con extracto de marzo"
- **ENTONCES** el saldo de "Bank A" es 1234.56 BOB
- **Y** ingresos y gastos del mes no cambian y el asiento cuadra en BOB contra ajustes de patrimonio

#### Scenario: Ajuste sin motivo
- **CUANDO** el usuario registra un ajuste de 15.44 BOB sin motivo
- **ENTONCES** se rechaza con el código `VALIDATION_FAILED`

### Requirement: Cuentas no activas no admiten movimientos
El sistema DEBE (MUST) rechazar registrar, postear, editar financieramente o anular una transacción que genere asientos sobre una cuenta archivada (`ACCOUNT_ARCHIVED`) o cerrada (`ACCOUNT_CLOSED`), incluidas las reversas; la cuenta debe reactivarse primero.
Trace: FR-ACCOUNTS-007, INV-026 · Priority: Must

#### Scenario: Gasto en una cuenta archivada
- **CUANDO** el usuario registra un gasto de 20.00 BOB en "Bank B" archivada (saldo 0.00 BOB)
- **ENTONCES** se rechaza con el código `ACCOUNT_ARCHIVED` y el saldo sigue en 0.00 BOB

#### Scenario: Anular un gasto de una cuenta archivada después
- **CUANDO** el usuario anula un gasto posteado de 30.00 BOB cuya cuenta fue archivada después de registrarlo
- **ENTONCES** se rechaza con el código `ACCOUNT_ARCHIVED` y la transacción sigue `posted`

### Requirement: Listado y filtrado de transacciones
El sistema DEBE (MUST) listar las transacciones del workspace con filtros combinables por rango de fechas, cuentas, tipo, estado, categoría (incluidas subcategorías), tag, contraparte, rango de monto, moneda, origen y valor de custom field (igualdad, y rango para números, decimales y fechas), con orden configurable y paginación por cursor estable.
Trace: FR-TRANSACTIONS-012, FR-CLASSIFICATION-009, NFR-PERF-001 · Priority: Must

#### Scenario: Gastos de marzo en una cuenta y categoría
- **CUANDO** el usuario filtra por cuenta "Bank A", tipo gasto, categoría "Groceries" y fechas del 2026-03-01 al 2026-03-31 con límite 2 y existen 3 gastos que cumplen (45.90 BOB, 150.00 BOB y 200.00 BOB)
- **ENTONCES** la primera página trae 2 transacciones ordenadas por fecha descendente y un cursor
- **Y** la segunda página trae la restante sin repetir ni omitir ninguna

#### Scenario: Filtrar por centro de costo
- **CUANDO** en marzo de 2026 hay gastos de 45.90 BOB y 150.00 BOB con "centro_costo" = "oficina" y uno de 200.00 BOB con "casa", y el usuario filtra por "centro_costo" = "oficina"
- **ENTONCES** obtiene solo los gastos de 45.90 BOB y 150.00 BOB

### Requirement: Búsqueda de texto en transacciones
El sistema DEBERÍA ofrecer búsqueda de texto libre en descripción, notas y nombre de contraparte, insensible a acentos y mayúsculas; cuando se ofrece, DEBE (MUST) respetar el resto de filtros.
Trace: FR-TRANSACTIONS-013, NFR-PERF-002 · Priority: Should

#### Scenario: Búsqueda sin acentos
- **CUANDO** existe un gasto de 30.00 BOB con descripción "Farmacia Pública" y el usuario busca "farmacia publica"
- **ENTONCES** el gasto aparece en los resultados

### Requirement: Historial de cambios de la transacción
El detalle de una transacción DEBE (MUST) permitir consultar su historial de cambios con actor, fecha, acción y diff antes/después, incluidas creación, ediciones, cambios de estado y anulación, a todo miembro que pueda ver la transacción, incluido VIEWER.
Trace: FR-TRANSACTIONS-014, FR-AUDIT-004 · Priority: Must

#### Scenario: Historial tras editar y anular
- **CUANDO** el usuario registra un gasto de 120.00 BOB, cambia su monto a 102.00 BOB y luego lo anula
- **ENTONCES** el historial muestra tres entradas en orden: creación, edición (120.00 BOB → 102.00 BOB) y anulación con su motivo

#### Scenario: VIEWER consulta el historial de una transacción
- **CUANDO** un usuario VIEWER de "W1" abre el detalle de un gasto de 120.00 BOB que un EDITOR editó a 102.00 BOB
- **ENTONCES** ve el historial con actor, fecha y cambio de 120.00 BOB a 102.00 BOB
- **Y** el historial no incluye registros de otras entidades ni de otros workspaces

### Requirement: Duplicar una transacción como nueva
El sistema PUEDE ofrecer duplicar una transacción existente como una nueva; cuando lo hace, DEBE (MUST) copiar cuenta, monto, splits, contraparte y descripción, usar por defecto la fecha de hoy del workspace y dejar elegir `pending` o `posted`, sin vínculo contable con la original.
Trace: FR-TRANSACTIONS-015 · Priority: Could

#### Scenario: Duplicar el pago del alquiler
- **CUANDO** el usuario duplica un gasto de 2500.00 BOB en "Rent" del 2026-02-01 el día 2026-03-01 eligiendo `pending`
- **ENTONCES** existe un gasto nuevo pendiente de 2500.00 BOB en "Rent" con fecha 2026-03-01 y el original no cambia

### Requirement: Registro en lote de transacciones importadas
El sistema DEBE (MUST) registrar un lote de hasta 1 000 filas importadas de una misma cuenta como una sola unidad: cada fila nueva DEBE (MUST) crear su transacción posteada con su asiento cuadrado por moneda, su auditoría con origen import y como actor quien aprobó, su recorrido de creación y los mismos eventos que publica el registro individual. La cuenta, la moneda, la escala y los periodos cerrados DEBEN (MUST) validarse para todo el lote con el mismo resultado que fila por fila; si una fila viola una regla del dominio, el lote completo DEBE (MUST) rechazarse con ese código y NO DEBE (MUST NOT) quedar creada ninguna de sus transacciones. Una fila cuya referencia externa ya tiene una transacción no anulada en la cuenta DEBE (MUST) informarse como existente y NO DEBE (MUST NOT) crearse otra, también cuando dos lotes con las mismas referencias se registran a la vez.
Trace: FR-IMPORTS-010, NFR-PERF-007, NFR-DATA-016 · Priority: Must

#### Scenario: Lote de 200 gastos e ingresos
- **CUANDO** "Banco BOB" tiene saldo contable 4000.00 BOB y la EDITOR "Ana" aprueba un import cuyo lote tiene 150 salidas que suman 3750.00 BOB y 50 entradas que suman 5000.00 BOB
- **ENTONCES** existen 200 transacciones posteadas con origen import y 200 asientos, cada uno con suma 0.00 BOB
- **Y** el saldo contable de "Banco BOB" es 5250.00 BOB
- **Y** hay 200 registros de auditoría de creación con origen import y actor "Ana"
- **Y** se publicaron 200 eventos de transacción creada, 200 de transacción posteada y 200 de asiento posteado

#### Scenario: Una fila en periodo cerrado rechaza el lote
- **CUANDO** el periodo "2026-08" está cerrado y un lote de 200 filas trae una fila del 2026-08-15
- **ENTONCES** el lote se rechaza con `PERIOD_CLOSED`
- **Y** no existe ninguna de sus 200 transacciones y el saldo de "Banco BOB" no cambia

#### Scenario: Filas ya registradas en el lote
- **CUANDO** un lote de 200 filas trae 20 cuyas referencias ya tienen una transacción no anulada en "Banco BOB"
- **ENTONCES** se crean 180 transacciones
- **Y** las 20 restantes se informan como existentes con su transacción

#### Scenario: Dos lotes simultáneos con las mismas referencias
- **CUANDO** dos lotes con las mismas 200 referencias de "Banco BOB" se registran al mismo tiempo
- **ENTONCES** cada referencia tiene exactamente una transacción no anulada
- **Y** la suma de creadas entre ambos lotes es 200

### Requirement: Equivalencia entre el registro en lote y el individual
Para los mismos datos de entrada, el registro en lote de filas importadas DEBE (MUST) producir el mismo resultado observable que registrar cada fila como una transacción individual de origen import: mismo tipo, estado, fecha, cuenta, monto, moneda, categoría y descripción; los mismos movimientos del ledger por cuenta y moneda; los mismos campos de auditoría y de recorrido; y los mismos tipos y contenidos de eventos, salvo identificadores e instantes.
Trace: FR-IMPORTS-010, NFR-DATA-016 · Priority: Must

#### Scenario: Tres filas por los dos caminos
- **CUANDO** en dos workspaces idénticos se registran las filas "02/10/2026 PAGO QR CAFÉ 18.00 BOB de salida", "02/10/2026 PAGO QR CAFÉ 18.00 BOB de salida" y "05/10/2026 ABONO SUELDO 8000.00 BOB de entrada", en uno por el registro en lote y en el otro de a una
- **ENTONCES** ambos workspaces tienen 2 gastos de 18.00 BOB "Sin categoría" y 1 ingreso de 8000.00 BOB "Ingreso sin categoría", posteados
- **Y** los movimientos del ledger por cuenta y moneda son iguales y cada asiento suma 0.00 BOB
- **Y** los registros de auditoría, el recorrido y los eventos coinciden salvo identificadores e instantes

### Requirement: Transacciones de cargos de tarjeta administradas por la tarjeta
Los gastos que son cargos de una tarjeta (registrados o adoptados desde la tarjeta) DEBEN (MUST) aparecer en el listado, los filtros y el detalle de transacciones como gastos, con sus porciones por componente identificadas como cargo de la tarjeta y la tarjeta de origen; editar su monto, cuenta, fecha, moneda o la categoría de sus porciones, o anularlos fuera de la tarjeta, DEBE (MUST) rechazarse con `TRANSACTION_MANAGED_EXTERNALLY` indicando la tarjeta; editar la descripción, las notas, los tags y la contraparte DEBE (MUST) seguir permitido sin tocar el ledger. Las porciones de un cargo DEBEN (MUST) sumar el monto de la transacción.
Trace: FR-DEBT-013, FR-TRANSACTIONS-009, INV-021 · Priority: Should

#### Scenario: Cargo de la tarjeta en el listado
- **CUANDO** el usuario lista las transacciones de "Visa Oro BOB" de octubre de 2026
- **ENTONCES** ve el gasto de 4.80 BOB del 2026-10-25 con las porciones interés 4.00 BOB en "Intereses pagados" y seguro 0.80 BOB en "Seguros", identificado como cargo de "Visa Oro"

#### Scenario: Cambiar el monto del cargo desde transacciones
- **CUANDO** el EDITOR cambia desde transacciones el monto del cargo de 4.80 BOB a 5.00 BOB
- **ENTONCES** se rechaza con `TRANSACTION_MANAGED_EXTERNALLY` y el cargo sigue en 4.80 BOB

#### Scenario: Nota en el cargo
- **CUANDO** el EDITOR agrega la nota "interés por pago parcial de septiembre" al cargo de 4.80 BOB
- **ENTONCES** la nota queda registrada y el asiento del cargo no cambia

### Requirement: Edición descriptiva de transacciones administradas desde la pantalla
El detalle de una transacción de desembolso o de pago de préstamo no anulada DEBE (MUST) ofrecer a los roles con edición editar su descripción y sus notas desde la pantalla, sin mostrar campos financieros. El de un cargo de tarjeta DEBE (MUST) ofrecer editar su descripción, notas y contraparte, y NO DEBE (MUST NOT) ofrecer editar sus tags, que viven en las porciones administradas por la tarjeta (D531). El monto, la cuenta, la fecha, la moneda y la categoría de sus porciones DEBEN (MUST) verse como solo lectura, indicando la tarjeta que lo administra. Guardar esos datos NO DEBE (MUST NOT) crear, modificar ni revertir asientos. Un VIEWER y una transacción anulada NO DEBEN (MUST NOT) ofrecer la edición.
Trace: FR-DEBT-002, FR-DEBT-007, FR-DEBT-013, FR-TRANSACTIONS-009 · Priority: Should

#### Scenario: Nota en un pago de préstamo desde la pantalla
- **CUANDO** el EDITOR abre el pago de 2342.02 BOB del 2026-11-15 del "Préstamo vehicular" y elige editar la descripción y las notas
- **ENTONCES** el formulario muestra solo la descripción y las notas
- **Y** al guardar la nota "pagado en ventanilla" la nota queda registrada y el asiento del pago no cambia

#### Scenario: Cargo de tarjeta con campos financieros de solo lectura
- **CUANDO** el EDITOR abre para editar el cargo de 4.80 BOB del 2026-10-25 de "Visa Oro BOB"
- **ENTONCES** el monto 4.80 BOB, la cuenta, la fecha y las categorías "Intereses pagados" y "Seguros" se muestran como solo lectura, indicando que los administra "Visa Oro"
- **Y** al guardar la nota "interés por pago parcial de septiembre" la nota queda registrada y el cargo sigue en 4.80 BOB

#### Scenario: VIEWER sin edición
- **CUANDO** un VIEWER abre el pago de 2342.02 BOB del "Préstamo vehicular"
- **ENTONCES** ve el desglose y el préstamo de origen, y no se le ofrece editar

#### Scenario: Pago de préstamo anulado
- **CUANDO** el EDITOR abre un pago de préstamo que se anuló desde el préstamo
- **ENTONCES** no se le ofrece editar la descripción ni las notas

### Requirement: Monto primero en el alta
En el alta de una transacción, el monto DEBE (MUST) ser el primer campo del formulario, recibir el foco al abrir la página de alta y pedir el teclado decimal. La tecla de acción del teclado virtual DEBE (MUST) indicar que sigue otro campo. En la edición de una transacción existente, ningún campo DEBE (MUST) recibir el foco automáticamente.
Trace: FR-TRANSACTIONS-002, NFR-USAB-006, NFR-USAB-007 · Priority: Must

#### Scenario: Abrir el alta en el teléfono
- **CUANDO** el EDITOR abre la página de alta de transacción con una ventana de 360 px de ancho
- **ENTONCES** el monto es el primer campo del formulario y tiene el foco
- **Y** el campo pide el teclado decimal y su tecla de acción es "siguiente"

#### Scenario: Editar una transacción
- **CUANDO** el EDITOR abre la edición de un gasto de 120.00 BOB
- **ENTONCES** ningún campo del formulario tiene el foco al cargar

### Requirement: Registrar y seguir registrando
Tras registrar una transacción desde la página de alta con la acción principal, el sistema DEBE (MUST) quedarse en el formulario y dejarlo listo para otra: conservar el tipo, la cuenta, la fecha y el estado; vaciar el monto y los demás datos; usar una clave de idempotencia nueva y llevar el foco al monto. DEBE (MUST) mostrar un aviso con el tipo y el monto registrados y las acciones "Deshacer" y "Ver". La acción secundaria "Registrar e ir al detalle" DEBE (MUST) registrar y abrir el detalle de la transacción.
Trace: FR-TRANSACTIONS-001, FR-TRANSACTIONS-010, NFR-USAB-007 · Priority: Must

#### Scenario: Dos gastos seguidos
- **CUANDO** "Banco BOB" tiene saldo 1000.00 BOB y el EDITOR registra el 2026-11-25 un gasto de 45.00 BOB en "Alimentación" con la acción principal
- **ENTONCES** el formulario sigue abierto con el monto vacío, "Banco BOB" como cuenta, la fecha 2026-11-25 y el foco en el monto
- **Y** aparece el aviso "Gasto de Bs 45,00 registrado" con "Deshacer" y "Ver"
- **Y** al registrar luego un gasto de 30.00 BOB en "Transporte" existen dos gastos distintos y el saldo de "Banco BOB" es 925.00 BOB

#### Scenario: Registrar e ir al detalle
- **CUANDO** el EDITOR registra un gasto de 45.00 BOB en "Banco BOB" con "Registrar e ir al detalle"
- **ENTONCES** se abre el detalle de ese gasto con el aviso de registrada

#### Scenario: Ver desde el aviso
- **CUANDO** el EDITOR pulsa "Ver" en el aviso del gasto de 45.00 BOB
- **ENTONCES** se abre el detalle de ese gasto y el aviso deja de mostrarse

### Requirement: Deshacer un registro desde el aviso
La acción "Deshacer" del aviso de registro DEBE (MUST) anular la transacción registrada con las mismas reglas que la anulación desde el detalle (versión esperada, reversa del asiento, auditoría y evento) y un motivo predefinido en el idioma de la interfaz; NO DEBE (MUST NOT) borrar la transacción. DEBE (MUST) estar disponible mientras el aviso siga visible, sin límite de tiempo, y ejecutar una sola anulación aunque se active varias veces. Si la anulación se rechaza, el aviso DEBE (MUST) mostrar el mensaje del catálogo de errores y la transacción DEBE (MUST) quedar como estaba.
Trace: FR-TRANSACTIONS-009, FR-LEDGER-005, INV-008, NFR-USAB-009 · Priority: Must

#### Scenario: Deshacer un gasto
- **CUANDO** "Banco BOB" quedó en 955.00 BOB tras registrar un gasto de 45.00 BOB y el EDITOR pulsa "Deshacer" en su aviso
- **ENTONCES** el gasto queda anulado con el motivo "Deshecho desde el aviso de registro" y existe la reversa de su asiento
- **Y** el saldo de "Banco BOB" vuelve a 1000.00 BOB y el aviso dice "Registro anulado" sin la acción "Deshacer"

#### Scenario: Periodo cerrado entre el registro y el deshacer
- **CUANDO** se registró un gasto de 45.00 BOB del 2026-10-31, después se cerró el periodo "2026-10" y el EDITOR pulsa "Deshacer"
- **ENTONCES** el aviso muestra el mensaje de periodo cerrado del catálogo
- **Y** el gasto sigue posteado y el saldo de "Banco BOB" sigue en 955.00 BOB

#### Scenario: Doble activación de Deshacer
- **CUANDO** el EDITOR activa "Deshacer" dos veces seguidas sobre el gasto de 45.00 BOB
- **ENTONCES** existe una sola anulación y una sola reversa
- **Y** no se muestra ningún error

#### Scenario: Deshacer varios minutos después
- **CUANDO** pasan 10 minutos desde el registro del gasto de 45.00 BOB sin cerrar el aviso
- **ENTONCES** "Deshacer" sigue disponible y anula el gasto

### Requirement: Cuenta recordada en el dispositivo
Al abrir el alta sin una cuenta indicada en el enlace, el sistema DEBE (MUST) preseleccionar la última cuenta con la que el mismo usuario registró en ese workspace desde ese dispositivo, si la cuenta sigue activa. Una cuenta indicada en el enlace DEBE (MUST) tener prioridad. Recordar la cuenta NO DEBE (MUST NOT) modificar el perfil del usuario ni generar registros de auditoría, y la falta de almacenamiento en el navegador NO DEBE (MUST NOT) impedir el alta.
Trace: NFR-USAB-007 · Priority: Should

#### Scenario: Siguiente alta en el mismo dispositivo
- **CUANDO** el EDITOR registró un gasto de 45.00 BOB en "Banco BOB" y vuelve a abrir el alta en el mismo navegador y workspace
- **ENTONCES** "Banco BOB" está preseleccionada
- **Y** en otro workspace del mismo usuario el alta no preselecciona ninguna cuenta

#### Scenario: Cuenta indicada en el enlace
- **CUANDO** la cuenta recordada es "Banco BOB" y el EDITOR abre el alta desde el detalle de "Caja USD"
- **ENTONCES** "Caja USD" está preseleccionada

#### Scenario: Cuenta recordada archivada
- **CUANDO** la cuenta recordada "Banco BOB" se archivó y el EDITOR abre el alta
- **ENTONCES** ninguna cuenta está preseleccionada

#### Scenario: Sin cambios en el perfil
- **CUANDO** el EDITOR registra tres gastos de 10.00 BOB en cuentas distintas
- **ENTONCES** la versión de su perfil no cambia y no hay registros de auditoría de cambio de preferencias

### Requirement: Acceso directo para registrar
Quien puede editar en el workspace DEBE (MUST) tener en la barra superior de todas las páginas de la aplicación, salvo la propia página de alta, un acceso "Registrar" que abre el alta de transacción. Quien solo puede ver NO DEBE (MUST NOT) verlo.
Trace: FR-TRANSACTIONS-001, NFR-USAB-006 · Priority: Should

#### Scenario: Acceso del EDITOR
- **CUANDO** un EDITOR está en "Presupuestos"
- **ENTONCES** la barra superior muestra "Registrar" y al activarlo se abre el alta de transacción con el foco en el monto

#### Scenario: Sin acceso para el VIEWER
- **CUANDO** un VIEWER está en "Transacciones"
- **ENTONCES** la barra superior no muestra "Registrar"
