'use client';

import { useLocale, useTranslations } from 'next-intl';
import { usePathname } from 'next/navigation';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { routing } from '../../i18n/routing';
import { ProblemMessage } from '../errors/ProblemMessage';
import { useFocusFirstErrorOnSubmit } from './common/forms';
import { installStore } from './common/install';
import { NoticeRegion, NoticesProvider } from './common/notices';
import { WorkspaceSelector } from './identity/IdentityViews';
import { switchLocalePath, type UiLocale } from './identity/logic';
import { localized, useSession } from './session-context';
import { NotificationBell } from './notifications/NotificationBell';
import { RecurringNavCount } from './recurring/RecurringNavCount';
import {
  activeNav,
  initialOf,
  isNotificationsRoute,
  NAV_ITEMS,
  NEW_TRANSACTION_PATH,
  showQuickAdd,
  type NavKey,
} from './shell/nav';

// `beforeinstallprompt` llega una sola vez y puede adelantarse al botón de Mis preferencias: la escucha se registra al
// cargar el módulo del marco (change add-pwa-install, decisión 4).
installStore.start();

/** Nombre de cada idioma de la UI en el catálogo `Locales`. */
const LOCALE_NAME: Record<UiLocale, 'es-BO' | 'en-US' | 'pt-BR'> = { es: 'es-BO', en: 'en-US', pt: 'pt-BR' };

/**
 * Marco de las páginas autenticadas (docs/28 §2.1, §10): enlace "saltar al contenido", barra superior (`banner`) con
 * producto, selector de workspace y menú de usuario (preferencias, nuevo workspace, idioma, cerrar sesión),
 * navegación principal (sidebar desde 768 px, panel plegable en móvil) con `aria-current` y el contenido en `main`.
 */
export function AppFrame({ children }: { children: ReactNode }) {
  const t = useTranslations('App');
  const tHome = useTranslations('Home');
  const tAuth = useTranslations('Auth');
  const locale = useLocale();
  const pathname = usePathname() ?? '/';
  const { state, selectWorkspace, logout } = useSession();
  const [switching, setSwitching] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const navId = useId();

  // Tras un envío rechazado por la validación, el foco va al resumen o al primer campo inválido (decisión 2 del change).
  useFocusFirstErrorOnSubmit();

  // En móvil, el panel de navegación se cierra al cambiar de ruta.
  useEffect(() => setNavOpen(false), [pathname]);

  const frame = (body: ReactNode, bar?: ReactNode, nav?: ReactNode) => (
    <NoticesProvider>
      <a className="pf-skip" href="#contenido">
        {t('skipToContent')}
      </a>
      <div className="pf-shell">
        <header className="pf-topbar">
          {nav ? (
            <button
              type="button"
              className="pf-icon-button pf-nav-toggle"
              aria-expanded={navOpen}
              aria-controls={navId}
              onClick={() => setNavOpen((open) => !open)}
            >
              <MenuIcon />
              <span className="pf-sr-only">{t('menu')}</span>
            </button>
          ) : null}
          <a className="pf-brand" href={localized(locale, '/')}>
            <span className="pf-brand-mark" aria-hidden="true">
              PF
            </span>
            <span>PFOS</span>
            <span className="pf-sr-only"> — {t('home')}</span>
          </a>
          <span className="pf-topbar-spacer" />
          {bar}
        </header>
        {nav ? (
          <nav id={navId} className="pf-sidenav" aria-label={t('nav')} data-open={navOpen}>
            {nav}
          </nav>
        ) : null}
        <main id="contenido" tabIndex={-1} className="pf-main">
          <div className="pf-main-inner">{body}</div>
        </main>
        {/* Región de avisos persistente: montada también mientras carga (change add-quick-capture). */}
        <NoticeRegion />
      </div>
    </NoticesProvider>
  );

  if (state.status === 'loading') return frame(<p data-testid="loading">{t('loading')}</p>);
  if (state.status === 'expired') {
    return frame(
      <div className="pf-status">
        <h1>{tAuth('expiredTitle')}</h1>
        <p role="alert">{tAuth('reasons.expired')}</p>
        {/* Route handler del BFF (redirección al IdP): requiere navegación completa, no <Link>. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/api/bff/auth/login">{tAuth('login')}</a>
      </div>,
    );
  }
  if (state.status === 'error') return frame(<ProblemMessage problem={state.problem} locale={locale} />);

  const { me, active } = state;
  const current = activeNav(pathname);
  return frame(
    <>
      {active?.isDemo ? (
        // Indicador persistente y no descartable (add-demo-data, FR-IDENTITY-014): toda pantalla del workspace demo.
        <p data-testid="demo-indicator" role="note" className="pf-demo">
          {t('demoIndicator')}
        </p>
      ) : null}
      {children}
    </>,
    <>
      <div className="pf-ws">
        <WorkspaceSelector
          t={(key, values) => t(key as never, values as never)}
          memberships={me.memberships}
          activeId={active?.workspaceId}
          busy={switching}
          onSelect={(id) => {
            setSwitching(true);
            void selectWorkspace(id).finally(() => setSwitching(false));
          }}
        />
      </div>
      {showQuickAdd(pathname, active?.role) ? (
        // Acceso directo al alta (add-quick-capture): solo quien puede editar y no dentro del alta.
        <a className="pf-quick-add" href={localized(locale, NEW_TRANSACTION_PATH)}>
          <span aria-hidden="true">＋</span>
          <span className="pf-quick-add-label">{t('quickAdd')}</span>
        </a>
      ) : null}
      <NotificationBell
        href={localized(locale, '/notificaciones')}
        current={isNotificationsRoute(pathname)}
      />
      <UserMenu
        greeting={tHome('greeting', { name: me.displayName })}
        initial={initialOf(me.displayName)}
        pathname={pathname}
        onLogout={() => void logout()}
      />
      <span data-testid="ready" hidden>
        {t('ready')}
      </span>
    </>,
    <ul className="pf-nav-list">
      {NAV_ITEMS.map((item) => (
        <li key={item.key}>
          <a
            className="pf-nav-link"
            href={localized(locale, item.path)}
            aria-current={current === item.key ? 'page' : undefined}
          >
            <NavIcon name={item.key} />
            <span>{t(item.key)}</span>
            {item.key === 'recurring' ? <RecurringNavCount /> : null}
          </a>
        </li>
      ))}
    </ul>,
  );
}

/**
 * Cierra un disclosure con un clic fuera o con Escape, escuchando en `document` (no en el contenedor): en WebKit el
 * clic no enfoca el botón y el foco queda en `body`, donde un `onKeyDown` del contenedor no recibe la tecla
 * (D533, TC-PLATFORM-WEBUI-025). Con Escape devuelve el foco al botón. Devuelve la función que quita los oyentes.
 */
export function dismissOnOutsideOrEscape(
  doc: EventTarget,
  isOutside: (target: Node) => boolean,
  close: () => void,
  focusToggle: () => void,
): () => void {
  const onPointer = (e: Event) => {
    if (isOutside(e.target as Node)) close();
  };
  const onKey = (e: Event) => {
    if ((e as KeyboardEvent).key !== 'Escape') return;
    close();
    focusToggle();
  };
  doc.addEventListener('pointerdown', onPointer);
  doc.addEventListener('keydown', onKey);
  return () => {
    doc.removeEventListener('pointerdown', onPointer);
    doc.removeEventListener('keydown', onKey);
  };
}

/** Menú de usuario como disclosure: Escape y clic fuera lo cierran; Escape devuelve el foco al botón. */
function UserMenu({
  greeting,
  initial,
  pathname,
  onLogout,
}: {
  greeting: string;
  initial: string;
  pathname: string;
  onLogout: () => void;
}) {
  const t = useTranslations('App');
  const tLocales = useTranslations('Locales');
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    return dismissOnOutsideOrEscape(
      document,
      (target) => !!rootRef.current && !rootRef.current.contains(target),
      () => setOpen(false),
      () => toggleRef.current?.focus(),
    );
  }, [open]);

  return (
    <div ref={rootRef} className="pf-user">
      <button
        ref={toggleRef}
        type="button"
        className="pf-user-toggle"
        data-testid="user-menu"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="pf-avatar" aria-hidden="true">
          {initial}
        </span>
        <span data-testid="welcome" className="pf-hide-sm">
          {greeting}
        </span>
        <span className="pf-sr-only">{t('userMenu')}</span>
        <ChevronIcon />
      </button>
      <div id={panelId} className="pf-user-panel" hidden={!open}>
        <ul>
          <li>
            <a className="pf-menu-item" href={localized(locale, '/preferencias')}>
              {t('preferences')}
            </a>
          </li>
          <li>
            <a className="pf-menu-item" href={localized(locale, '/workspaces/nuevo')}>
              {t('newWorkspace')}
            </a>
          </li>
        </ul>
        <div className="pf-menu-sep" />
        <nav aria-label={t('language')}>
          <p className="pf-menu-heading" aria-hidden="true">
            {t('language')}
          </p>
          <div className="pf-langs">
            {routing.locales.map((l) => (
              <a
                key={l}
                href={switchLocalePath(pathname, l)}
                hrefLang={l}
                lang={l}
                aria-current={l === locale ? 'true' : undefined}
                onClick={() => {
                  // Como en Preferencias: la cookie de next-intl evita volver al idioma anterior en rutas sin prefijo.
                  document.cookie = `NEXT_LOCALE=${l}; path=/; SameSite=Lax`;
                }}
              >
                {tLocales(LOCALE_NAME[l])}
              </a>
            ))}
          </div>
        </nav>
        <div className="pf-menu-sep" />
        <button type="button" className="pf-menu-item" data-testid="logout" onClick={onLogout}>
          {t('logout')}
        </button>
      </div>
    </div>
  );
}

const svgProps = {
  className: 'pf-icon',
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
  focusable: false,
} as const;

function MenuIcon() {
  return (
    <svg {...svgProps}>
      <path d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  );
}

function ChevronIcon() {
  return (
    <svg {...svgProps} style={{ width: '1rem', height: '1rem' }}>
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

/** Iconos de trazo dibujados en línea (sin dependencia ni recursos externos); solo decorativos. */
const NAV_PATHS: Record<NavKey, string> = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  transactions: 'M7 7h13m0 0-3-3m3 3-3 3M17 17H4m0 0 3-3m-3 3 3 3',
  accounts: 'M3 7h18v12H3zM3 11h18M7 15h3',
  fx: 'M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15m0 5v-5h5',
  classification: 'M3 4h7l10 10-6 6L4 10zM7.5 7.5h.01',
  rules: 'M4 6h16M4 12h10M4 18h6M18 14l3 3-3 3M21 17h-7',
  planning: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5M8 14h3',
  recurring: 'M4 12a8 8 0 0 1 13.7-5.6L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.6L4 15.5M4 20v-4.5h4.5',
  cashFlow: 'M3 17l5-6 4 3 4-7 5 5M3 21h18',
  forecasts: 'M3 20V4M3 20h18M7 15l4-4 3 3 6-7M7 9v3M11 7v3M14 9v3M20 5v3',
  spendingAnomalies: 'M3 20h18M6 17l4-5 3 3 5-7M18 8h-3m3 0v3',
  goals: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01',
  debt: 'M3 6h18v12H3zM3 10h18M7 15h4M15 15h2',
  reports: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  documents: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6',
  settings:
    'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM4 12h2M18 12h2M12 4v2M12 18v2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M6.3 17.7l1.4-1.4M16.3 7.7l1.4-1.4',
};

function NavIcon({ name }: { name: NavKey }) {
  return (
    <svg {...svgProps}>
      <path d={NAV_PATHS[name]} />
    </svg>
  );
}
