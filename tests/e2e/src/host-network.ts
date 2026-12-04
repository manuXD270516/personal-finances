import { readdirSync, readFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';

/**
 * Contexto del flake de `fx-conversion-costs` (docs/38 §5): Chromium corre en el host del runner y escucha los cambios
 * de red del kernel (netlink). Detener o arrancar un contenedor del stack (`forecast-degradation` detiene y vuelve a
 * levantar `ml-forecasting`) crea o borra un par `veth` y cambia el estado del puente de Docker; Chromium lo toma como un
 * cambio de red del equipo y aborta con `net::ERR_NETWORK_CHANGED` las peticiones en vuelo y las que empiezan en esa
 * ventana, sea cual sea el contenedor. En CI se vio el aborto del callback del login o del `goto` justo al terminar el
 * `up --wait`. Estas funciones esperan a que el host deje de cambiar antes de seguir.
 */

const SYS_NET = '/sys/class/net';

function readSys(path: string): string {
  try {
    return readFileSync(path, 'utf8').trim();
  } catch {
    return '-'; // `carrier` falla con EINVAL cuando la interfaz está caída
  }
}

/** Huella del estado de red del host que ve Chromium: interfaces, estado operativo, portadora y direcciones. Vacía fuera de Linux. */
export function snapshotHostNetwork(): string {
  if (process.platform !== 'linux') return '';
  let names: string[];
  try {
    names = readdirSync(SYS_NET).sort();
  } catch {
    return '';
  }
  const parts = names.map(
    (n) => `${n}:${readSys(`${SYS_NET}/${n}/operstate`)}:${readSys(`${SYS_NET}/${n}/carrier`)}`,
  );
  const addresses = Object.entries(networkInterfaces())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([n, list]) => `${n}=${(list ?? []).map((a) => a.cidr ?? a.address).join(',')}`);
  return [...parts, ...addresses].join('|');
}

export interface QuietOptions {
  /** Tiempo sin cambios que se exige (3 s: los eventos del puente llegan hasta ~2 s después del `up --wait`). */
  readonly quietMs?: number;
  /** Tope de espera; al agotarse sigue la corrida (el reintento del login cubre el resto). */
  readonly maxMs?: number;
  readonly pollMs?: number;
  readonly snapshot?: () => string;
  readonly now?: () => number;
  readonly wait?: (ms: number) => Promise<void>;
}

export interface QuietResult {
  readonly waitedMs: number;
  readonly changes: number;
  readonly quiet: boolean;
}

/** Espera a que la huella de red del host no cambie durante `quietMs` (o hasta `maxMs`). */
export async function waitForHostNetworkQuiet(options: QuietOptions = {}): Promise<QuietResult> {
  const quietMs = options.quietMs ?? 3_000;
  const maxMs = options.maxMs ?? 20_000;
  const pollMs = options.pollMs ?? 250;
  const snapshot = options.snapshot ?? snapshotHostNetwork;
  const now = options.now ?? Date.now;
  const wait = options.wait ?? ((ms: number) => sleep(ms));
  const start = now();
  let last = snapshot();
  let lastChange = start;
  let changes = 0;
  for (;;) {
    await wait(pollMs);
    const at = now();
    const current = snapshot();
    if (current !== last) {
      last = current;
      lastChange = at;
      changes += 1;
    }
    if (at - lastChange >= quietMs) return { waitedMs: at - start, changes, quiet: true };
    if (at - start >= maxMs) return { waitedMs: at - start, changes, quiet: false };
  }
}
