/**
 * The `app` scheme: its name, its one origin and its privileges (M0 plan 4.5; STD-SEC-02).
 *
 * @remarks
 * Owns: the constants of the scheme and the one registration call, which must run before `ready`.
 * Does not own: serving it (`handler.ts`) or which roots it reaches (`roots.ts`).
 * Runs in: Electron main.
 *
 * SECURITY: `bypassCSP` is never set, so the policy of `headers.ts` binds every page of the scheme.
 * One origin, `app://bundle`: a second host would be a second origin, and every fetch to it would
 * need cross-origin headers and a wider policy (M0 plan 1.4, row 6).
 */
import type { CustomScheme, Privileges } from 'electron';

/** The scheme name, without the colon. */
export const APP_SCHEME = 'app';
/** The one host. */
export const APP_HOST = 'bundle';
/** The one origin of the application's pages and workers. */
export const APP_ORIGIN = `${APP_SCHEME}://${APP_HOST}`;

/** What the scheme may do: standard URL rules, a secure context, `fetch`, streams, V8 code cache. */
export const APP_SCHEME_PRIVILEGES: Privileges = {
  standard: true,
  secure: true,
  supportFetchAPI: true,
  stream: true,
  codeCache: true,
};

/** The part of Electron's `protocol` module that registration needs. */
export interface SchemeRegistrar {
  registerSchemesAsPrivileged(schemes: CustomScheme[]): void;
}

/** Registers the privileged schemes; call once, before the `ready` event. */
export function registerSchemePrivileges(
  protocol: SchemeRegistrar,
  extra: readonly CustomScheme[] = [],
): void {
  protocol.registerSchemesAsPrivileged([
    { scheme: APP_SCHEME, privileges: APP_SCHEME_PRIVILEGES },
    ...extra,
  ]);
}
