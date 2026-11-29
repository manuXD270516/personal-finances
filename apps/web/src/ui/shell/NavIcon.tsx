import type { NavKey } from './nav';

export const svgProps = {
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

export function MenuIcon() {
  return (
    <svg {...svgProps}>
      <path d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  );
}

export function ChevronIcon() {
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

/** Tres puntos del destino «Más» de la barra inferior. */
export function MoreIcon() {
  return (
    <svg {...svgProps} strokeWidth={3}>
      <path d="M5 12h.01M12 12h.01M19 12h.01" />
    </svg>
  );
}

export function NavIcon({ name }: { name: NavKey }) {
  return (
    <svg {...svgProps}>
      <path d={NAV_PATHS[name]} />
    </svg>
  );
}
