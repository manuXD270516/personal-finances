import { describe, expect, it } from 'vitest';
import { waitForHostNetworkQuiet } from './host-network.js';

/** Reloj simulado: cada `wait` avanza el tiempo y la huella se lee de una tabla por instante. */
function fakeClock(states: (t: number) => string) {
  let t = 0;
  return {
    now: () => t,
    wait: async (ms: number) => {
      t += ms;
    },
    snapshot: () => states(t),
  };
}

describe('espera de quietud de la red del host tras detener o arrancar un contenedor', () => {
  it('con la red estable termina al cumplirse el tiempo de quietud', async () => {
    const clock = fakeClock(() => 'eth0:up:1');
    const result = await waitForHostNetworkQuiet({ ...clock, quietMs: 3_000, maxMs: 20_000, pollMs: 250 });
    expect(result).toEqual({ waitedMs: 3_000, changes: 0, quiet: true });
  });

  it('cada cambio reinicia la cuenta: espera quietMs desde el último', async () => {
    // veth nuevo a 1 s y el puente cambia de estado a 2,5 s.
    const clock = fakeClock((t) => (t < 1_000 ? 'a' : t < 2_500 ? 'a|veth' : 'a|veth|up'));
    const result = await waitForHostNetworkQuiet({ ...clock, quietMs: 3_000, maxMs: 20_000, pollMs: 250 });
    expect(result.quiet).toBe(true);
    expect(result.changes).toBe(2);
    expect(result.waitedMs).toBe(5_500);
  });

  it('con la red cambiando sin parar corta en el tope y lo informa', async () => {
    const clock = fakeClock((t) => `estado-${t}`);
    const result = await waitForHostNetworkQuiet({ ...clock, quietMs: 3_000, maxMs: 5_000, pollMs: 250 });
    expect(result.quiet).toBe(false);
    expect(result.waitedMs).toBe(5_000);
  });
});
