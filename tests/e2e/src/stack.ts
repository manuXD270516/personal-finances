import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compose, composeContext, serviceStates } from '../../../scripts/stack/src/lib/compose.js';
import { interpolateEnv, parseEnvLines } from '../../../scripts/stack/src/lib/dotenv.js';
import { renderEnv } from '../../../scripts/stack/src/lib/env-template.js';
import { waitForHostNetworkQuiet } from './host-network.js';
import { portsFor, resolvePortPrefix } from './ports.js';

/**
 * Stack desechable de la suite E2E: proyecto Compose `pfos-e2e` (nunca `pfos` ni contenedores ajenos), `.env`
 * temporal generado desde `.env.example` con secretos aleatorios propios y puertos 4xxxx (no chocan con un `pfos`
 * de desarrollo ni con `pfos-test`). Modo B: las mismas imágenes que en producción, con Keycloak real.
 */
export const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '../../..');
export const E2E_PROJECT = e2eProject();

/**
 * Proyecto Compose de la corrida: `pfos-e2e` por defecto; `PF_E2E_PROJECT=pfos-e2e-<algo>` permite correr la suite en
 * paralelo desde otro worktree (siempre con prefijo `pfos`, nunca contenedores ajenos).
 */
function e2eProject(): string {
  const name = process.env['PF_E2E_PROJECT'] ?? 'pfos-e2e';
  if (!/^pfos-e2e[a-z0-9-]*$/.test(name))
    throw new Error(`PF_E2E_PROJECT debe empezar con pfos-e2e: ${name}`);
  return name;
}

/** Primer dígito de los puertos publicados (`4` ⇒ 4xxxx); `PF_E2E_PORT_PREFIX=3` evita choques entre corridas paralelas. Solo 3 o 4: otro valor falla antes de tocar Docker. */
const PORT_PREFIX = resolvePortPrefix(process.env['PF_E2E_PORT_PREFIX']);

/** Perfiles de Compose del stack E2E: producto completo, pronósticos reales y proxy TLS (change add-e2e-https). */
export const E2E_PROFILES = ['core', 'ml', 'tls'] as const;

/** Raíz de la autoridad interna del proxy TLS dentro del contenedor (Caddy, `/data` en tmpfs). */
const TLS_ROOT_IN_CONTAINER = '/data/caddy/pki/authorities/local/root.crt';

/** Puerto del servidor de providers simulados en el host (`2<prefijo>090`, fuera del rango efímero de Linux 32768–60999 para no chocar con conexiones salientes del runner; `PF_E2E_FX_SIM_PORT` lo cambia). */
export const FX_SIM_PORT = Number.parseInt(process.env['PF_E2E_FX_SIM_PORT'] ?? `2${PORT_PREFIX}090`, 10);

/** Variables que comparten global setup y workers (Playwright hereda `process.env` del proceso principal). */
export const ENV_FILE_VAR = 'PF_E2E_ENV_FILE';

export function createEnvFile(): string {
  const dir = mkdtempSync(join(tmpdir(), 'pfos-e2e-'));
  const file = join(dir, '.env');
  const example = readFileSync(join(ROOT, '.env.example'), 'utf8');
  const ports = portsFor(example, PORT_PREFIX);
  // CI reutiliza las imágenes del job `image` (FINANCE_*_IMAGE en el entorno del proceso).
  // Sin red en E2E: los providers de tasas de mercado apuntan a providers SIMULADOS por el harness
  // (`src/fx-sim.ts`, servidor HTTP local en el host; add-market-rate-providers 7.2), nunca a la red real. El cron
  // de consulta corre cada 24 h: las pruebas disparan cada ciclo (`triggerPoll`) para controlar el escenario.
  const simUrl = `http://host.docker.internal:${FX_SIM_PORT}`;
  const e2eOverrides = new Map([
    ['FX_PROVIDER_PRIMARY', 'paralelo_bo'],
    ['FX_PROVIDER_FALLBACK', 'dolarapi_bo'],
    ['FX_PROVIDER_OFFICIAL', 'dolarapi_bo'],
    ['FX_POLL_INTERVAL', '24h'],
    // La alerta de obsolescencia no puede ser menor que el intervalo de consulta (add-rate-feed-alerts): sin esto la
    // validación deja los providers deshabilitados y la cola `fx.poll-market-rates` no se registra.
    ['FX_FEED_STALE_ALERT_AFTER', '24h'],
    ['FX_BACKFILL_ENABLED', 'true'],
    // El job de recurrencia pasa las ocurrencias a próxima/atrasada: cada minuto para no esperar al cron horario.
    ['COMMITMENTS_SCHEDULER_CRON', '* * * * *'],
    ['COMMITMENTS_SUBSCRIPTIONS_CRON', '* * * * *'],
    ['DEBT_CARDS_CRON', '* * * * *'],
    // Proveedor de exchange SIMULADO (add-banking-providers): sin red; PROHIBIDO en staging y producción.
    ['IMPORTS_PROVIDER_FAKE_ENABLED', 'true'],
    // Pronósticos (add-expense-forecasts): el perfil `ml` del stack E2E levanta el servicio real.
    ['FORECASTING_ENABLED', 'true'],
    // Reintentos acortados (add-ml-forecasting-service 8.6): con el servicio caído la corrida termina `FAILED` en el
    // primer intento en vez de esperar la espera creciente de 5 min (el valor por omisión son 5 intentos).
    ['FORECASTING_MAX_ATTEMPTS', '1'],
    // HTTPS delante de la web, Keycloak y la subida de archivos (change add-e2e-https, D516): la cookie `__Host-` con
    // `Secure` solo viaja en WebKit sobre https. `APP_PUBLIC_URL`, el redirect URI del realm, `OIDC_ISSUER_URL` y
    // `KC_HOSTNAME` salen de estas por interpolación; la cookie y sus atributos no cambian.
    ['WEB_PUBLIC_URL', 'https://localhost:${PF_WEB_TLS_PORT}'],
    ['OIDC_PUBLIC_BASE_URL', 'https://localhost:${PF_KEYCLOAK_TLS_PORT}'],
    ['OBJECT_STORAGE_PUBLIC_ENDPOINT', 'https://localhost:${PF_OBJECT_STORAGE_TLS_PORT}'],
    ['OBJECT_STORAGE_CORS_ORIGINS', 'https://localhost:${PF_WEB_TLS_PORT}'],
  ]);
  const extra = new Map([
    ['FX_PROVIDER_PARALELO_BO_URL', simUrl],
    ['FX_PROVIDER_DOLARAPI_BO_URL', simUrl],
  ]);
  // Las claves que no están en `.env.example` (URL de los simulados) se agregan al final del `.env` desechable.
  writeFileSync(file, renderEnv(example, new Map([...e2eOverrides, ...extra]), ports).text);
  return file;
}

/** Valores interpolados del `.env` desechable (solo para los tests: contraseñas de prueba, URLs, puertos). */
export function readEnv(file = process.env[ENV_FILE_VAR]): Record<string, string> {
  if (!file || !existsSync(file))
    throw new Error(`${ENV_FILE_VAR} no apunta a un .env (¿corrió el global setup?)`);
  return interpolateEnv(parseEnvLines(readFileSync(file, 'utf8')));
}

export function processEnvFor(file: string): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  // Los valores del `.env` desechable mandan: no heredar variables de la sesión que los pisen.
  for (const k of Object.keys(env)) {
    if (
      /^(PF_DEV_|DATABASE_|OBJECT_STORAGE_|OIDC_|BFF_|SESSION_|WEB_PUBLIC_URL$|FINANCE_API_URL$|PFOS_ENV$)/.test(
        k,
      )
    ) {
      delete env[k];
    }
  }
  env['PF_COMPOSE_PROJECT'] = E2E_PROJECT;
  env['PF_ENV_FILE'] = file;
  return env;
}

/** `pnpm <script> -- <args>` en la raíz, como lo ejecutaría el desarrollador; salida visible en la consola. */
export function pnpm(script: string, args: readonly string[], env: NodeJS.ProcessEnv): Promise<void> {
  return new Promise((resolvePromise, reject) => {
    // shell: pnpm es un .cmd en Windows; los argumentos son fijos del harness (sin datos externos).
    const child = spawn(['pnpm', script, ...(args.length ? ['--', ...args] : [])].join(' '), {
      cwd: ROOT,
      env,
      shell: true,
      stdio: 'inherit',
    });
    child.on('error', reject);
    child.on('close', (code) =>
      code === 0 ? resolvePromise() : reject(new Error(`pnpm ${script} terminó con código ${code}`)),
    );
  });
}

export function removeEnvFile(file: string): void {
  rmSync(resolve(file, '..'), { recursive: true, force: true });
}

const ML_SERVICE = 'ml-forecasting';

/**
 * Copia (con `exec cat`: `docker cp` no lee los `tmpfs`) la raíz de la autoridad efímera del proxy TLS a `<carpeta del .env desechable>/tls-root.crt` y fija
 * `NODE_EXTRA_CA_CERTS` para que los workers de Playwright (que heredan `process.env`) confíen en ella desde Node
 * (alta de usuarios en Keycloak, revocación de tokens). Nunca `NODE_TLS_REJECT_UNAUTHORIZED=0`. Se borra con la carpeta.
 */
export async function trustTlsAuthority(file: string): Promise<string> {
  const target = join(resolve(file, '..'), 'tls-root.crt');
  const env = processEnvFor(file);
  const result = await compose(
    [...E2E_PROFILES],
    ['exec', '-T', 'tls-proxy', 'cat', TLS_ROOT_IN_CONTAINER],
    { mode: 'capture', env },
    composeContext(env),
  );
  if (result.code !== 0 || !result.stdout.includes('BEGIN CERTIFICATE'))
    throw new Error(`no se pudo leer la raíz de la autoridad del proxy TLS: ${result.stderr}`);
  writeFileSync(target, result.stdout);
  process.env['NODE_EXTRA_CA_CERTS'] = target;
  return target;
}

/**
 * Detiene o arranca el servicio `ml-forecasting` del stack E2E (siempre con `-p <proyecto E2E>`; nunca otro proyecto).
 * `start` espera a que quede healthy. Sirve para las pruebas de degradación (add-ml-forecasting-service 8.6).
 */
export async function setMlService(action: 'stop' | 'start'): Promise<void> {
  const file = process.env[ENV_FILE_VAR];
  if (!file) throw new Error(`${ENV_FILE_VAR} no apunta a un .env (¿corrió el global setup?)`);
  const ctx = composeContext(processEnvFor(file));
  const args =
    action === 'stop'
      ? ['stop', ML_SERVICE]
      : ['up', '-d', '--no-deps', '--wait', '--wait-timeout', '120', ML_SERVICE];
  const result = await compose([...E2E_PROFILES], args, { mode: 'capture', env: processEnvFor(file) }, ctx);
  if (result.code !== 0)
    throw new Error(`docker compose ${action} ${ML_SERVICE} terminó con ${result.code}: ${result.stderr}`);
  await settleAfterContainerChange();
}

/**
 * Deja el stack como estaba antes de detener o arrancar un contenedor: la web (a través del proxy TLS) y Keycloak
 * responden, y la red del host quedó quieta. Arrancar o detener un contenedor crea o borra un `veth` y Chromium (en el
 * host) lo toma como un cambio de red: aborta con `net::ERR_NETWORK_CHANGED` las peticiones del primer test que sigue
 * (docs/38 §5, `fx-conversion-costs`). Esperar a la quietud evita que ese aborto caiga dentro del siguiente test.
 */
export async function settleAfterContainerChange(): Promise<void> {
  const base = readEnv();
  const targets = [
    `${base['WEB_PUBLIC_URL']}/api/bff/session`,
    `${base['OIDC_PUBLIC_BASE_URL']}/realms/pfos/.well-known/openid-configuration`,
  ];
  const deadline = Date.now() + 60_000;
  for (const url of targets) {
    for (;;) {
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(5_000) });
        if (res.status < 500) break;
      } catch {
        // el proxy o el servicio aún no responden: se reintenta hasta el plazo
      }
      if (Date.now() > deadline) throw new Error(`el stack no responde tras el cambio de contenedor: ${url}`);
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  const quiet = await waitForHostNetworkQuiet();
  process.stderr.write(
    `[e2e] red del host ${quiet.quiet ? 'quieta' : 'sin quietud (tope)'} tras ${quiet.waitedMs} ms (${quiet.changes} cambios)
`,
  );
}

/** Estado y salud (`healthy`, `exited`…) de los servicios del stack E2E, por nombre de servicio de Compose. */
export async function serviceHealth(): Promise<Record<string, { state: string; health: string }>> {
  const file = process.env[ENV_FILE_VAR];
  if (!file) throw new Error(`${ENV_FILE_VAR} no apunta a un .env (¿corrió el global setup?)`);
  const states = await serviceStates(composeContext(processEnvFor(file)));
  return Object.fromEntries(states.map((s) => [s.Service, { state: s.State, health: s.Health ?? '' }]));
}

/**
 * Vuelca los logs de los contenedores del stack E2E a `<dir>/<servicio>.log` (con marcas de tiempo) justo antes de
 * bajarlo, para subirlos como artefacto cuando un test falla (docs/38 §4: el flake de la banda predicha no se podía
 * diagnosticar sin los logs del worker). Los secretos del stack E2E son de prueba (`.env` desechable). No lanza.
 */
export async function dumpServiceLogs(dir: string, file = process.env[ENV_FILE_VAR]): Promise<void> {
  try {
    if (!file) return;
    mkdirSync(dir, { recursive: true });
    const env = processEnvFor(file);
    const ctx = composeContext(env);
    const states = await serviceStates(ctx);
    for (const { Service } of states) {
      const result = await compose(
        [...E2E_PROFILES],
        ['logs', '--no-color', '--timestamps', Service],
        { mode: 'capture', env },
        ctx,
      );
      writeFileSync(join(dir, `${Service}.log`), result.stdout + result.stderr);
    }
  } catch (err) {
    process.stderr.write(`[e2e] no se pudieron volcar los logs: ${String(err)}\n`);
  }
}
