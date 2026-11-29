import { describe, expect, it } from 'vitest';
import {
  activeNav,
  BOTTOM_BAR,
  groupOf,
  initialOf,
  isBottomBarSection,
  moreIsCurrent,
  NAV_GROUPS,
  NAV_ITEMS,
  showBottomBar,
  showQuickAdd,
  stripLocale,
} from './nav';

describe('navegación principal del marco', () => {
  it('quita el prefijo de locale y la barra final', () => {
    expect(stripLocale('/')).toBe('/');
    expect(stripLocale('/en')).toBe('/');
    expect(stripLocale('/pt/cuentas/')).toBe('/cuentas');
    expect(stripLocale('/cuentas')).toBe('/cuentas');
    expect(stripLocale('/entradas')).toBe('/entradas');
  });

  it('marca la sección activa, incluidas sus subrutas', () => {
    expect(activeNav('/')).toBe('home');
    expect(activeNav('/en')).toBe('home');
    expect(activeNav('/transacciones/nueva')).toBe('transactions');
    expect(activeNav('/transferencias/nueva')).toBe('transactions');
    // add-basic-csv-import: importaciones de extractos CSV.
    expect(activeNav('/imports')).toBe('transactions');
    expect(activeNav('/en/imports/nueva')).toBe('transactions');
    expect(activeNav('/pt/imports/0198f0aa')).toBe('transactions');
    expect(activeNav('/en/cuentas/abc')).toBe('accounts');
    expect(activeNav('/instituciones')).toBe('accounts');
    expect(activeNav('/fx/conversiones/nueva')).toBe('fx');
    expect(activeNav('/clasificacion')).toBe('classification');
    // Phase 6 (add-rule-engine): reglas de clasificación y su editor.
    expect(activeNav('/reglas')).toBe('rules');
    expect(activeNav('/en/reglas/nueva')).toBe('rules');
    expect(activeNav('/pt/reglas/0198f0aa')).toBe('rules');
    expect(activeNav('/planificacion/periodos')).toBe('planning');
    expect(activeNav('/en/planificacion')).toBe('planning');
    expect(activeNav('/pt/configuracion')).toBe('settings');
    // Phase 6 (add-document-attachments): página de documentos.
    expect(activeNav('/documentos')).toBe('documents');
    expect(activeNav('/en/documentos')).toBe('documents');
    // Phase 3 (add-recurrence-engine): detalle de definición y de ocurrencia (enlace de las notificaciones).
    expect(activeNav('/recurring')).toBe('recurring');
    expect(activeNav('/en/recurring/0198f0aa')).toBe('recurring');
    expect(activeNav('/recurring/occurrences/0198f0bb')).toBe('recurring');
    // Phase 8 (add-expense-forecasts): pronósticos.
    expect(activeNav('/pronosticos')).toBe('forecasts');
    expect(activeNav('/en/pronosticos')).toBe('forecasts');
    // Phase 9 (add-spending-anomaly-detection): gastos atípicos.
    expect(activeNav('/gastos-atipicos')).toBe('spendingAnomalies');
    expect(activeNav('/pt/gastos-atipicos')).toBe('spendingAnomalies');
    // Phase 7 (add-cash-flow-forecast): calendario de flujo de caja.
    expect(activeNav('/flujo-de-caja')).toBe('cashFlow');
    expect(activeNav('/en/flujo-de-caja')).toBe('cashFlow');
    // Phase 4 (add-loans): Deudas → préstamos.
    expect(activeNav('/debts')).toBe('debt');
    expect(activeNav('/en/debts/nuevo')).toBe('debt');
    expect(activeNav('/pt/debts/0198f0aa/comparar')).toBe('debt');
    // Phase 4 (add-savings-goals): Metas → listado, alta, detalle y reservas por cuenta.
    expect(activeNav('/goals')).toBe('goals');
    expect(activeNav('/en/goals/nuevo')).toBe('goals');
    expect(activeNav('/pt/goals/0198f0aa')).toBe('goals');
    expect(activeNav('/goals/reservas')).toBe('goals');
    // Phase 7 (add-financial-reports): catálogo y reportes.
    expect(activeNav('/reportes')).toBe('reports');
    expect(activeNav('/en/reportes/ingresos-gastos')).toBe('reports');
    // La evolución del patrimonio cuelga del Home (add-net-worth-evolution).
    expect(activeNav('/patrimonio')).toBe('home');
    expect(activeNav('/en/patrimonio')).toBe('home');
  });

  it('no marca nada fuera de la navegación principal ni por prefijo parcial', () => {
    expect(activeNav('/preferencias')).toBeUndefined();
    expect(activeNav('/workspaces/nuevo')).toBeUndefined();
    expect(activeNav('/cuentasx')).toBeUndefined();
    expect(activeNav('/recurringx')).toBeUndefined();
    expect(activeNav('/debtsx')).toBeUndefined();
    expect(activeNav('/goalsx')).toBeUndefined();
    expect(activeNav('/importsx')).toBeUndefined();
  });

  it('usa la primera letra del nombre visible para el avatar', () => {
    expect(initialOf('owner demo')).toBe('O');
    expect(initialOf('  Ñandú')).toBe('Ñ');
    expect(initialOf('')).toBe('?');
  });
});

describe('acceso «＋ Registrar» de la barra superior (add-quick-capture)', () => {
  it('[TC-TRANSACTIONS-QUICK-014] se muestra a quien puede editar, salvo en el alta', () => {
    expect(showQuickAdd('/presupuestos', 'EDITOR')).toBe(true);
    expect(showQuickAdd('/en/presupuestos', 'OWNER')).toBe(true);
    expect(showQuickAdd('/transacciones', 'EDITOR')).toBe(true);
    expect(showQuickAdd('/transacciones/nueva', 'EDITOR')).toBe(false);
    expect(showQuickAdd('/pt/transacciones/nueva', 'EDITOR')).toBe(false);
  });

  it('[TC-TRANSACTIONS-QUICK-015] no se muestra al VIEWER ni sin rol', () => {
    expect(showQuickAdd('/presupuestos', 'VIEWER')).toBe(false);
    expect(showQuickAdd('/presupuestos', undefined)).toBe(false);
  });
});

describe('grupos de navegación y barra inferior (refine-mobile-navigation)', () => {
  it('[TC-PLATFORM-MOBNAV-009] cada sección está en exactamente un grupo y los grupos van en el orden de docs/28', () => {
    expect(NAV_GROUPS.map((g) => g.key)).toEqual(['daily', 'plan', 'analyze', 'organize', 'settings']);
    const all = NAV_GROUPS.flatMap((g) => g.items);
    expect([...all].sort()).toEqual(NAV_ITEMS.map((i) => i.key).sort());
    expect(new Set(all).size).toBe(all.length);
  });

  it('[TC-PLATFORM-MOBNAV-009] D525: Flujo de caja en Planificar, Gastos atípicos en Analizar y Clasificación en Organizar', () => {
    expect(groupOf('cashFlow')).toBe('plan');
    expect(groupOf('spendingAnomalies')).toBe('analyze');
    expect(groupOf('classification')).toBe('organize');
    expect(groupOf('transactions')).toBe('daily');
    expect(groupOf('reports')).toBe('analyze');
    expect(groupOf('settings')).toBe('settings');
  });

  it('[TC-PLATFORM-MOBNAV-001] la barra inferior tiene Inicio, Transacciones, Registrar, Plan y Más, en ese orden', () => {
    expect([...BOTTOM_BAR]).toEqual(['home', 'transactions', 'register', 'planning', 'more']);
  });

  it('[TC-PLATFORM-MOBNAV-005] «Más» lleva la marca de sección actual solo para secciones sin destino propio', () => {
    expect(isBottomBarSection(activeNav('/planificacion/presupuestos'))).toBe(true);
    expect(moreIsCurrent(activeNav('/planificacion/presupuestos'))).toBe(false);
    expect(moreIsCurrent(activeNav('/'))).toBe(false);
    expect(moreIsCurrent(activeNav('/en/transacciones'))).toBe(false);
    expect(moreIsCurrent(activeNav('/reportes'))).toBe(true);
    expect(moreIsCurrent(activeNav('/cuentas'))).toBe(true);
    // Fuera de la navegación principal (preferencias): ninguna sección actual.
    expect(moreIsCurrent(activeNav('/preferencias'))).toBe(false);
  });

  it('[TC-PLATFORM-MOBNAV-014] la barra inferior no se dibuja en el alta de transacción', () => {
    expect(showBottomBar('/transacciones/nueva')).toBe(false);
    expect(showBottomBar('/en/transacciones/nueva')).toBe(false);
    expect(showBottomBar('/transacciones')).toBe(true);
    expect(showBottomBar('/')).toBe(true);
  });
});
