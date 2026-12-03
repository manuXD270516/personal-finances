import { unitOfWorkKysely } from '@pf/platform/api';
import { sql } from 'kysely';

/**
 * Ejecuta `run` con la unión por bucles anidados desactivada para esa sentencia (`SET LOCAL enable_nestloop`; fix-budget-risk-perf).
 * Con estadísticas desactualizadas (un workspace creado después del último ANALYZE de `txn.transaction` y de
 * `txn.transaction_split` no figura en ellas) el planificador estima 1 fila por lado y elige un `Nested Loop` que, por cada
 * porción, recorre el rango de fechas de las transacciones y descarta con `Join Filter` las que no son la suya: porciones ×
 * transacciones del rango comparaciones (4,5 millones para 3 000 gastos, ~0,8 s en un equipo rápido y ~1,8 s en un runner del
 * nightly). Esta consulta agrega un rango de fechas completo, así que su unión es siempre por hash o por mezcla y nunca por
 * bucle: el resultado es el mismo con cualquier plan. La configuración vuelve al valor por omisión al terminar la sentencia
 * para no afectar a las demás de la unidad de trabajo; si `run` falla, la transacción ya está abortada y se propaga el error.
 */
export async function withHashJoins<T>(run: () => Promise<T>): Promise<T> {
  const db = unitOfWorkKysely();
  await sql`SET LOCAL enable_nestloop = off`.execute(db);
  const result = await run();
  await sql`SET LOCAL enable_nestloop = DEFAULT`.execute(db);
  return result;
}
