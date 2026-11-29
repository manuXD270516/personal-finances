/**
 * Navegación principal del marco autenticado (docs/28 §2.1): secciones habilitadas en Phase 1, en el orden de la
 * sidebar (más Planificación, Phase 2). Lógica pura (sin React) para poder probar qué sección queda activa en cada ruta.
 */

export type NavKey =
  | 'home'
  | 'transactions'
  | 'accounts'
  | 'fx'
  | 'classification'
  | 'rules'
  | 'planning'
  | 'recurring'
  | 'cashFlow'
  | 'forecasts'
  | 'spendingAnomalies'
  | 'goals'
  | 'debt'
  | 'reports'
  | 'documents'
  | 'settings';

export interface NavItem {
  readonly key: NavKey;
  /** Ruta sin prefijo de locale. */
  readonly path: string;
  /** Otras rutas que pertenecen a la sección (p. ej. transferencias dentro de Transacciones). */
  readonly also?: readonly string[];
}

export const NAV_ITEMS: readonly NavItem[] = [
  { key: 'home', path: '/' },
  // add-basic-csv-import: el asistente "Importar CSV" (/imports) cuelga de Transacciones.
  { key: 'transactions', path: '/transacciones', also: ['/transferencias', '/imports'] },
  { key: 'accounts', path: '/cuentas', also: ['/instituciones'] },
  { key: 'fx', path: '/fx' },
  { key: 'classification', path: '/clasificacion' },
  // Phase 6 (add-rule-engine): reglas de clasificación (lista, editor, ejecución sobre el historial y cobertura).
  { key: 'rules', path: '/reglas' },
  // Phase 2 (add-financial-periods): calendario financiero; pf-p2b agrega presupuestos bajo /planificacion.
  { key: 'planning', path: '/planificacion/periodos', also: ['/planificacion'] },
  // Phase 3 (add-recurrence-engine): pagos recurrentes (Próximos, Por aprobar con contador, Definiciones); la lista
  // de próximos pagos con comprometido y saldo proyectado (add-upcoming-payments) cuelga de la misma sección.
  { key: 'recurring', path: '/recurring', also: ['/pagos-proximos'] },
  // Phase 7 (add-cash-flow-forecast): calendario de flujo de caja 7/30/60/90 con el saldo esperado y el riesgo de déficit.
  { key: 'cashFlow', path: '/flujo-de-caja' },
  // Phase 8 (add-expense-forecasts): pronósticos de gasto e ingreso con rango probable, conocidos y motivos.
  { key: 'forecasts', path: '/pronosticos' },
  // Phase 9 (add-spending-anomaly-detection): gastos atípicos con el motivo, descarte y restauración (OWNER y EDITOR).
  { key: 'spendingAnomalies', path: '/gastos-atipicos' },
  // Phase 4 (add-savings-goals): Metas de ahorro (listado, alta, detalle y reservas por cuenta).
  { key: 'goals', path: '/goals' },
  // Phase 4 (add-loans): Deudas → préstamos (lista, alta, detalle y comparación con la tabla del banco).
  { key: 'debt', path: '/debts' },
  // Phase 7 (add-financial-reports): catálogo de reportes y los seis reportes disponibles con filtros, drill-down y CSV.
  { key: 'reports', path: '/reportes' },
  // Phase 6 (add-document-attachments): Documentos (todos los adjuntos del espacio de trabajo y la cuota).
  { key: 'documents', path: '/documentos' },
  { key: 'settings', path: '/configuracion' },
];

/**
 * Grupos de la navegación (docs/28 §2.1; D525 de docs/86 para Flujo de caja, Gastos atípicos y Clasificación): los mismos
 * en el cajón «Más» y en la barra lateral. Cada `NavKey` está en exactamente un grupo.
 */
export type NavGroupKey = 'daily' | 'plan' | 'analyze' | 'organize' | 'settings';

export interface NavGroup {
  readonly key: NavGroupKey;
  readonly items: readonly NavKey[];
}

export const NAV_GROUPS: readonly NavGroup[] = [
  { key: 'daily', items: ['home', 'transactions', 'accounts'] },
  { key: 'plan', items: ['planning', 'recurring', 'goals', 'debt', 'cashFlow'] },
  { key: 'analyze', items: ['reports', 'forecasts', 'spendingAnomalies', 'fx'] },
  { key: 'organize', items: ['documents', 'rules', 'classification'] },
  { key: 'settings', items: ['settings'] },
];

/** Grupo de una sección (siempre existe: lo garantiza el test de `NAV_GROUPS`). */
export function groupOf(key: NavKey): NavGroupKey {
  return NAV_GROUPS.find((g) => g.items.includes(key))!.key;
}

/** Destinos de la barra inferior (decisión 2 del change refine-mobile-navigation), en orden. */
export const BOTTOM_BAR = ['home', 'transactions', 'register', 'planning', 'more'] as const;
export type BottomBarKey = (typeof BOTTOM_BAR)[number];

/** Secciones con destino propio en la barra inferior; el resto vive dentro de «Más». */
const BOTTOM_BAR_SECTIONS: readonly NavKey[] = ['home', 'transactions', 'planning'];

export function isBottomBarSection(key: NavKey | undefined): boolean {
  return key !== undefined && BOTTOM_BAR_SECTIONS.includes(key);
}

/** «Más» lleva la marca de sección actual cuando la sección activa no tiene destino propio en la barra. */
export function moreIsCurrent(key: NavKey | undefined): key is NavKey {
  return key !== undefined && !isBottomBarSection(key);
}

/** Ruta sin el prefijo de locale (`/en/cuentas` → `/cuentas`, `/pt` → `/`) ni barra final. */
export function stripLocale(pathname: string): string {
  const bare = pathname.replace(/^\/(?:es|en|pt)(?=\/|$)/, '') || '/';
  return bare.length > 1 ? bare.replace(/\/+$/, '') || '/' : bare;
}

const within = (path: string, base: string): boolean => path === base || path.startsWith(`${base}/`);

/** Sección activa para la ruta actual (`aria-current="page"`); `undefined` fuera de la navegación principal. */
export function activeNav(pathname: string): NavKey | undefined {
  const path = stripLocale(pathname);
  // La evolución del patrimonio (/patrimonio) y el detalle del disponible (/disponible, add-spendable-amount) cuelgan
  // del Home: no son secciones propias de la sidebar.
  if (path === '/' || within(path, '/patrimonio') || within(path, '/disponible')) return 'home';
  return NAV_ITEMS.find(
    (item) => item.path !== '/' && [item.path, ...(item.also ?? [])].some((base) => within(path, base)),
  )?.key;
}

/** Inicial para el avatar del menú de usuario (primera letra del nombre visible). */
export function initialOf(name: string): string {
  const first = Array.from(name.trim())[0];
  return first ? first.toLocaleUpperCase() : '?';
}

/**
 * La bandeja y el detalle de notificaciones (/notificaciones, /notificaciones/{id}) no son una sección de la
 * sidebar: su acceso es la campana de la barra superior, que se marca con aria-current en esas rutas.
 */
export function isNotificationsRoute(pathname: string): boolean {
  return within(stripLocale(pathname), '/notificaciones');
}

/** Ruta del alta de movimientos (sin prefijo de locale). */
export const NEW_TRANSACTION_PATH = '/transacciones/nueva';

/**
 * Acceso «＋ Registrar» de la barra superior (add-quick-capture, decisión 5): solo para quien puede editar el workspace
 * (la API decide la autorización; la UI solo oculta la acción) y no en el alta, para no duplicar la acción.
 */
export function showQuickAdd(pathname: string, role: 'OWNER' | 'EDITOR' | 'VIEWER' | undefined): boolean {
  return (role === 'OWNER' || role === 'EDITOR') && stripLocale(pathname) !== NEW_TRANSACTION_PATH;
}

/**
 * La barra inferior no se dibuja en el alta de transacción: allí la acción de registrar es la del formulario
 * (decisión 7 del change refine-mobile-navigation).
 */
export function showBottomBar(pathname: string): boolean {
  return stripLocale(pathname) !== NEW_TRANSACTION_PATH;
}
