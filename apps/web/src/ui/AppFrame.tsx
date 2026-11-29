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
import { BottomBar, MoreDrawer, NavGroups } from './shell/MobileNav';
import {
  activeNav,
  initialOf,
  isNotificationsRoute,
  NEW_TRANSACTION_PATH,
  showBottomBar,
  showQuickAdd,
} from './shell/nav';
import { ChevronIcon } from './shell/NavIcon';

// `beforeinstallprompt` llega una sola vez y puede adelantarse al botón de Mis preferencias: la escucha se registra al
// cargar el módulo del marco (change add-pwa-install, decisión 4).
installStore.start();

/** Nombre de cada idioma de la UI en el catálogo `Locales`. */
const LOCALE_NAME: Record<UiLocale, 'es-BO' | 'en-US' | 'pt-BR'> = { es: 'es-BO', en: 'en-US', pt: 'pt-BR' };

/**
 * Marco de las páginas autenticadas (docs/28 §2.1, §10): enlace "saltar al contenido", barra superior (`banner`) con
 * producto, selector de workspace y menú de usuario (preferencias, nuevo workspace, idioma, cerrar sesión),
 * navegación principal (barra lateral agrupada desde 768 px; bajo 768 px, barra inferior y cajón «Más», change
 * refine-mobile-navigation) con `aria-current` y el contenido en `main`.
 */
export function AppFrame({ children }: { children: ReactNode }) {
  const t = useTranslations('App');
  const tHome = useTranslations('Home');
  const tAuth = useTranslations('Auth');
  const locale = useLocale();
  const pathname = usePathname() ?? '/';
  const { state, selectWorkspace, logout } = useSession();
  const [switching, setSwitching] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLButtonElement>(null);

  // Tras un envío rechazado por la validación, el foco va al resumen o al primer campo inválido (decisión 2 del change).
  useFocusFirstErrorOnSubmit();

  // El cajón «Más» se cierra al cambiar de ruta.
  useEffect(() => setMoreOpen(false), [pathname]);

  const frame = (body: ReactNode, bar?: ReactNode, nav?: ReactNode, mobile?: ReactNode) => (
    <NoticesProvider>
      <a className="pf-skip" href="#contenido">
        {t('skipToContent')}
      </a>
      <div className="pf-shell">
        <header className="pf-topbar">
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
          <nav className="pf-sidenav" aria-label={t('nav')}>
            {nav}
          </nav>
        ) : null}
        <main id="contenido" tabIndex={-1} className="pf-main">
          <div className="pf-main-inner">{body}</div>
        </main>
        {/* Región de avisos persistente: montada también mientras carga (change add-quick-capture). */}
        <NoticeRegion />
        {mobile}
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
  const canEdit = active?.role === 'OWNER' || active?.role === 'EDITOR';
  const selector = (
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
  );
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
      <div className="pf-ws pf-topbar-ws">{selector}</div>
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
    <NavGroups locale={locale} current={current} />,
    <>
      {showBottomBar(pathname) ? (
        <BottomBar
          locale={locale}
          current={current}
          canRegister={canEdit}
          moreOpen={moreOpen}
          onMore={() => setMoreOpen(true)}
          moreRef={moreRef}
        />
      ) : null}
      <MoreDrawer
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        triggerRef={moreRef}
        locale={locale}
        current={current}
        workspace={<div className="pf-ws pf-drawer-ws">{selector}</div>}
      />
    </>,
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

/** `popover` es Newly (2025-01-27): sin soporte, el menú cae al disclosure con `hidden` y las escuchas de documento (D500). */
const supportsPopover = (): boolean =>
  typeof HTMLElement !== 'undefined' && 'popover' in HTMLElement.prototype;

/**
 * Menú de usuario con `popover="auto"` y `popovertarget` (M-08 del change refine-mobile-navigation): el navegador cierra con
 * un clic fuera y con Escape. Escape devuelve además el foco al botón con una escucha en `document` mientras está abierto:
 * en WebKit el clic no enfoca el botón y el foco queda en `body`, donde el navegador no lo restituye (D533,
 * TC-PLATFORM-WEBUI-025).
 */
export function UserMenu({
  greeting,
  initial,
  pathname,
  onLogout,
  nativePopover,
}: {
  greeting: string;
  initial: string;
  pathname: string;
  onLogout: () => void;
  /** Fuerza el modo (pruebas); por omisión se detecta el soporte de `popover`. */
  nativePopover?: boolean;
}) {
  const t = useTranslations('App');
  const tLocales = useTranslations('Locales');
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [native] = useState(() => nativePopover ?? supportsPopover());
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    if (native) {
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') toggleRef.current?.focus();
      };
      document.addEventListener('keydown', onKey);
      return () => document.removeEventListener('keydown', onKey);
    }
    // Respaldo sin `popover`: clic fuera y Escape cierran el disclosure.
    return dismissOnOutsideOrEscape(
      document,
      (target) => !!rootRef.current && !rootRef.current.contains(target),
      () => setOpen(false),
      () => toggleRef.current?.focus(),
    );
  }, [open, native]);

  return (
    <div ref={rootRef} className="pf-user">
      <button
        ref={toggleRef}
        type="button"
        className="pf-user-toggle"
        data-testid="user-menu"
        aria-expanded={open}
        aria-controls={panelId}
        {...(native ? { popoverTarget: panelId } : { onClick: () => setOpen((o) => !o) })}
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
      <div
        id={panelId}
        className="pf-user-panel"
        {...(native
          ? {
              popover: 'auto' as const,
              onToggle: (e: React.SyntheticEvent) =>
                setOpen((e.nativeEvent as ToggleEvent).newState === 'open'),
            }
          : { hidden: !open })}
      >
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
