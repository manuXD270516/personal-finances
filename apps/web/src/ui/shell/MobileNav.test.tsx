import { readFileSync } from 'node:fs';
import { NextIntlClientProvider } from 'next-intl';
import { createRef, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { UserMenu } from '../AppFrame';
import { BottomBar } from './MobileNav';

const messages = JSON.parse(
  readFileSync(new URL('../../../messages/es.json', import.meta.url), 'utf8'),
) as Record<string, unknown>;

const wrap = (node: ReactNode) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale="es" messages={messages} timeZone="America/La_Paz">
      {node}
    </NextIntlClientProvider>,
  );

const bar = (over: { canRegister?: boolean; current?: Parameters<typeof BottomBar>[0]['current'] }) =>
  wrap(
    <BottomBar
      locale="es"
      current={over.current}
      canRegister={over.canRegister ?? true}
      moreOpen={false}
      onMore={() => undefined}
      moreRef={createRef<HTMLButtonElement>()}
    />,
  );

/** Nombres de los destinos de la barra, en el orden del DOM. */
const destinations = (html: string): string[] =>
  [...html.matchAll(/<(?:a|button)\b[^>]*>(.*?)<\/(?:a|button)>/g)].map((m) =>
    m[1]!
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  );

describe('barra inferior: marcado estático', () => {
  it('[TC-PLATFORM-MOBNAV-001] EDITOR: Inicio, Transacciones, Registrar, Plan y Más, en ese orden, con Plan como actual', () => {
    const html = bar({ current: 'planning' });
    expect(html).toContain('aria-label="Navegación principal (móvil)"');
    expect(destinations(html)).toEqual(['Inicio', 'Transacciones', '＋ Registrar', 'Plan', 'Más']);
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(/<a[^>]*aria-current="page"[^>]*>[\s\S]*?Plan/.exec(html)).not.toBeNull();
    // El «＋» es decorativo: el nombre accesible de «Registrar» es solo el texto.
    expect(html).toContain('aria-hidden="true">＋</span>');
  });

  it('[TC-PLATFORM-MOBNAV-002] VIEWER: sin «Registrar»', () => {
    const html = bar({ canRegister: false, current: 'transactions' });
    expect(destinations(html)).toEqual(['Inicio', 'Transacciones', 'Plan', 'Más']);
    expect(html).not.toContain('Registrar');
  });

  it('[TC-PLATFORM-MOBNAV-005] con la sección actual dentro de «Más», el botón lo marca y lo nombra', () => {
    const html = bar({ current: 'reports' });
    const more = /<button\b[^>]*>/.exec(html)?.[0] ?? '';
    expect(more).toContain('class="pf-bottombar-link is-current"');
    expect(more).toContain('aria-label="Más, sección actual: Reportes"');
    expect(more).toContain('aria-haspopup="dialog"');
    expect(html).not.toContain('aria-current="page"');
  });

  it('[TC-PLATFORM-MOBNAV-005] sin sección dentro de «Más», el botón conserva su nombre «Más»', () => {
    const more = /<button\b[^>]*>/.exec(bar({ current: 'home' }))?.[0] ?? '';
    expect(more).not.toContain('is-current');
    expect(more).not.toContain('aria-label');
  });
});

describe('menú de usuario: marcado estático', () => {
  const menu = (nativePopover: boolean) =>
    wrap(
      <UserMenu
        greeting="Hola, Ana"
        initial="A"
        pathname="/cuentas"
        onLogout={() => undefined}
        nativePopover={nativePopover}
      />,
    );

  it('[TC-PLATFORM-MOBNAV-017] con soporte de popover, el botón apunta al panel y el panel es un popover auto', () => {
    const html = menu(true);
    const button = /<button\b[^>]*>/.exec(html)?.[0] ?? '';
    const target = /popovertarget="([^"]+)"/i.exec(button)?.[1];
    expect(target).toBeTruthy();
    expect(button).toContain('aria-expanded="false"');
    expect(html).toMatch(new RegExp(`<div[^>]*\\bid="${target}"[^>]*\\bpopover="auto"`));
    expect(html).not.toMatch(/<div[^>]*pf-user-panel[^>]*\bhidden/);
  });

  it('[TC-PLATFORM-MOBNAV-018] sin soporte, cae al disclosure con hidden (respaldo de D500)', () => {
    const html = menu(false);
    expect(html).not.toMatch(/popovertarget|popover=/i);
    expect(html).toMatch(/<div[^>]*pf-user-panel[^>]*\bhidden/);
  });
});

describe('hojas de estilo de la navegación móvil', () => {
  const css = readFileSync(new URL('../../../app/globals.css', import.meta.url), 'utf8').replace(
    /\/\*[\s\S]*?\*\//g,
    '',
  );

  it('[TC-PLATFORM-MOBNAV-011] el marco usa dvh y no vh', () => {
    expect(css).not.toMatch(/\d\s*vh\b/);
    expect(css).toMatch(/\.pf-shell\s*\{[^}]*min-height:\s*100dvh/);
    expect(css).toMatch(/\.pf-sidenav\s*\{[^}]*height:\s*calc\(100dvh/);
  });

  it('[TC-PLATFORM-MOBNAV-010] la barra reserva el área segura y el foco el alto de la barra', () => {
    expect(css).toMatch(/\.pf-bottombar\s*\{[^}]*env\(safe-area-inset-bottom/);
    expect(css).toMatch(/html:has\(\.pf-bottombar\)\s*\{[^}]*scroll-padding-bottom:[^;]*--pf-bottombar-h/);
  });

  it('[TC-PLATFORM-MOBNAV-013] la barra se oculta con :has() cuando un campo tiene el foco', () => {
    expect(css).toMatch(
      /\.pf-shell:has\(\s*:is\(\s*input:not\([\s\S]*?select,\s*textarea\s*\):focus\s*\)\s*\.pf-bottombar\s*\{\s*display:\s*none/,
    );
  });

  it('[TC-PLATFORM-MOBNAV-019] el cajón anima opacidad y desplazamiento solo sin preferencia de movimiento', () => {
    const block =
      /@media \(prefers-reduced-motion: no-preference\)\s*\{\s*\.pf-drawer \{[\s\S]*?@starting-style/.exec(
        css,
      )?.[0];
    expect(block).toBeTruthy();
    expect(block).toMatch(/transition-behavior:\s*allow-discrete/);
    expect(block).toMatch(/opacity 150ms/);
    expect(block).toMatch(/transform 200ms/);
    // Fuera de esa consulta, el cajón no declara ninguna transición.
    const outside = css.replace(block!, '');
    expect(outside).not.toMatch(/\.pf-drawer[^{]*\{[^}]*transition/);
  });
});
