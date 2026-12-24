/**
 * Restarting the application on the planner's word (the channel `app:restart`).
 *
 * @remarks
 * Owns: what is started again, also from an AppImage, and the quit by the normal path.
 * Does not own: who asks (`ipc/handlers/app.ts`) or what a quit closes (`index.ts`).
 * Runs in: Electron main. It takes `app` as an argument, so a test needs no Electron.
 */

/** The part of Electron's `app` that a restart uses. */
export interface RestartApp {
  relaunch(options?: { execPath?: string; args?: string[] }): void;
  quit(): void;
}

/** Makes the restart: the new start waits until this process has gone, so the instance lock is free. */
export function createRestart(
  app: RestartApp,
  start: { readonly appImage: string | undefined; readonly argv: readonly string[] },
): () => void {
  return () => {
    // An AppImage's executable lies in a mount that goes when it ends: the image file is started.
    if (start.appImage === undefined) app.relaunch();
    else app.relaunch({ execPath: start.appImage, args: start.argv.slice(1) });
    app.quit();
  };
}
