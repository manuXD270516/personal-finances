'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { RecurringNavCount } from '../recurring/RecurringNavCount';
import { localized } from '../session-context';
import { MoreIcon, NavIcon } from './NavIcon';
import { BOTTOM_BAR, moreIsCurrent, NAV_GROUPS, NAV_ITEMS, NEW_TRANSACTION_PATH, type NavKey } from './nav';

const PATH_OF = new Map(NAV_ITEMS.map((item) => [item.key, item.path]));

/**
 * Secciones agrupadas (D525 de docs/86): la misma lista en la barra lateral (desde 48em) y en el cajón «Más». Cada grupo
 * es una sección con su encabezado `<h2>`; la sección actual lleva `aria-current="page"`.
 */
export function NavGroups({ locale, current }: { locale: string; current: NavKey | undefined }) {
  const t = useTranslations('App');
  const tGroups = useTranslations('Nav.groups');
  const baseId = useId();
  return (
    <>
      {NAV_GROUPS.map((group) => {
        const headingId = `${baseId}-${group.key}`;
        return (
          <section key={group.key} className="pf-nav-group" aria-labelledby={headingId}>
            <h2 id={headingId} className="pf-nav-group-title">
              {tGroups(group.key)}
            </h2>
            <ul className="pf-nav-list">
              {group.items.map((key) => (
                <li key={key}>
                  <a
                    className="pf-nav-link"
                    href={localized(locale, PATH_OF.get(key)!)}
                    aria-current={current === key ? 'page' : undefined}
                  >
                    <NavIcon name={key} />
                    <span>{t(key)}</span>
                    {key === 'recurring' ? <RecurringNavCount /> : null}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}

/**
 * Barra inferior fija bajo 48em (decisión 2 del change refine-mobile-navigation): Inicio, Transacciones, «＋ Registrar»
 * (solo con permiso de edición), Plan y Más. «Más» abre el cajón y lleva la marca de sección actual cuando la sección
 * activa no tiene destino propio.
 */
export function BottomBar({
  locale,
  current,
  canRegister,
  moreOpen,
  onMore,
  moreRef,
}: {
  locale: string;
  current: NavKey | undefined;
  canRegister: boolean;
  moreOpen: boolean;
  onMore: () => void;
  moreRef: RefObject<HTMLButtonElement | null>;
}) {
  const t = useTranslations('BottomBar');
  const tApp = useTranslations('App');
  const currentMore = moreIsCurrent(current) ? current : undefined;
  return (
    <nav className="pf-bottombar" aria-label={t('label')} data-testid="bottom-bar">
      <ul>
        {BOTTOM_BAR.map((key) => {
          if (key === 'register') {
            return canRegister ? (
              <li key={key}>
                <a
                  className="pf-bottombar-link pf-bottombar-register"
                  href={localized(locale, NEW_TRANSACTION_PATH)}
                >
                  <span className="pf-bottombar-plus" aria-hidden="true">
                    ＋
                  </span>
                  <span className="pf-bottombar-label">{t('register')}</span>
                </a>
              </li>
            ) : null;
          }
          if (key === 'more') {
            return (
              <li key={key}>
                <button
                  ref={moreRef}
                  type="button"
                  className={currentMore ? 'pf-bottombar-link is-current' : 'pf-bottombar-link'}
                  aria-haspopup="dialog"
                  aria-expanded={moreOpen}
                  aria-label={currentMore ? t('moreCurrent', { section: tApp(currentMore) }) : undefined}
                  data-testid="bottom-more"
                  onClick={onMore}
                >
                  <MoreIcon />
                  <span className="pf-bottombar-label">{t('more')}</span>
                </button>
              </li>
            );
          }
          return (
            <li key={key}>
              <a
                className="pf-bottombar-link"
                href={localized(locale, PATH_OF.get(key)!)}
                aria-current={current === key ? 'page' : undefined}
              >
                <NavIcon name={key} />
                <span className="pf-bottombar-label">{t(key)}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Tiempo tras el cual el contenido del cajón se desmonta si no hubo transición de salida (movimiento reducido o sin soporte). */
const UNMOUNT_MS = 250;

/**
 * Cajón «Más» (decisión 3): `<dialog>` modal con `showModal()` (el navegador aporta la inertización del resto, el foco
 * contenido y Escape). El `<dialog>` persiste para poder animar la salida; su contenido (grupos y selector de workspace)
 * se monta al abrir y se desmonta tras la transición. El foco inicial va a «Cerrar» y vuelve a «Más» al cerrar (también
 * en WebKit, donde el clic no enfoca el botón). El toque en el fondo lo cierra: `closedby="any"` es Limited (D500).
 */
export function MoreDrawer({
  open,
  onClose,
  triggerRef,
  locale,
  current,
  workspace,
}: {
  open: boolean;
  onClose: () => void;
  triggerRef: RefObject<HTMLButtonElement | null>;
  locale: string;
  current: NavKey | undefined;
  workspace: ReactNode;
}) {
  const t = useTranslations('Drawer');
  const ref = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const [mounted, setMounted] = useState(open);

  useEffect(() => {
    if (open) setMounted(true);
  }, [open]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (open) {
      // StrictMode ejecuta el efecto dos veces: la guarda evita abrir dos veces un diálogo ya abierto.
      if (!el.open) {
        el.showModal();
        closeRef.current?.focus();
      }
      return undefined;
    }
    if (el.open) {
      el.close();
      triggerRef.current?.focus();
    }
    const timer = setTimeout(() => setMounted(false), UNMOUNT_MS);
    return () => clearTimeout(timer);
  }, [open, mounted, triggerRef]);

  return (
    <dialog
      ref={ref}
      className="pf-drawer"
      aria-labelledby={titleId}
      data-testid="more-drawer"
      onCancel={(e) => {
        // Escape: el cierre lo decide React; el navegador no debe cerrarlo por su cuenta.
        e.preventDefault();
        onClose();
      }}
      onClose={onClose}
      onKeyDown={(e) => {
        // Tab recorre el cajón en círculo: el foco nunca pasa a la página de atrás ni a la interfaz del navegador.
        if (e.key !== 'Tab') return;
        const items = [
          ...e.currentTarget.querySelectorAll<HTMLElement>(
            'a[href], button:not(:disabled), select:not(:disabled)',
          ),
        ];
        const first = items[0];
        const last = items[items.length - 1];
        if (!first || !last) return;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }}
      onClick={(e) => {
        // El clic en el fondo llega al propio `<dialog>`: se cierra solo si cae fuera de su caja (no en el relleno).
        if (e.target !== e.currentTarget) return;
        const r = e.currentTarget.getBoundingClientRect();
        const inside =
          r.top <= e.clientY && e.clientY <= r.bottom && r.left <= e.clientX && e.clientX <= r.right;
        if (!inside) onClose();
      }}
    >
      {open || mounted ? (
        <>
          <div className="pf-drawer-head">
            <h2 id={titleId} className="pf-drawer-title">
              {t('title')}
            </h2>
            <button ref={closeRef} type="button" className="pf-drawer-close" onClick={onClose}>
              {t('close')}
            </button>
          </div>
          <div className="pf-drawer-body">
            <div className="pf-drawer-ws">{workspace}</div>
            <div className="pf-drawer-groups">
              <NavGroups locale={locale} current={current} />
            </div>
          </div>
        </>
      ) : null}
    </dialog>
  );
}
