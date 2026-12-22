/**
 * Letting Playwright attach to a packaged application only once its window has loaded (M0 plan 10.5).
 *
 * @remarks
 * Owns: a debugger connection of its own, from the start until the first document has loaded.
 * Does not own: the launch (`app.ts`).
 * Runs in: Node 24 (Playwright's runner).
 *
 * `electron.launch` of Playwright 1.65 never returns when it attaches to a window whose first document
 * is committing. For an application folder it holds the application back with a preload script; a
 * packaged application takes none. So the application starts with a debugger that does not announce
 * itself (`--inspect-publish-uid=http`), and Playwright, which attaches when it reads the announcement,
 * waits. This module asks the main process until the window has loaded, and has it print the line.
 * Only the end-to-end fuses allow a debugger.
 */
import { createServer } from 'node:net';

/** True in the main process once the one window has loaded its document. */
const LOADED = `(() => {
  const pages = require('electron').webContents.getAllWebContents();
  return pages.length > 0 && pages.every((page) => page.getURL() !== '' && !page.isLoading());
})()`;

/** Prints what Node prints when it announces its debugger. */
const announce = (address: string): string =>
  `process._rawDebug(${JSON.stringify(`Debugger listening on ${address}`)})`;

const POLL_MS = 50;
const pause = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, POLL_MS));

/** A port that was free a moment ago. */
async function freePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  await new Promise((resolve) => server.close(resolve));
  if (address === null || typeof address === 'string') throw new Error('e2e: no free port');
  return address.port;
}

/** The debugger's address, once the started process listens. */
async function debuggerAddress(port: number, signal: AbortSignal): Promise<string> {
  for (;;) {
    signal.throwIfAborted();
    try {
      const reply = await fetch(`http://127.0.0.1:${String(port)}/json/list`, { signal });
      const [target] = (await reply.json()) as { webSocketDebuggerUrl: string }[];
      if (target !== undefined) return target.webSocketDebuggerUrl;
    } catch {
      // Not listening yet.
    }
    await pause();
  }
}

/** Evaluates `expression` in the process behind `socket`; undefined when it throws there. */
function evaluate(socket: WebSocket, expression: string, signal: AbortSignal): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const stop = new AbortController();
    const listen = { signal: stop.signal };
    const fail = (): void => {
      stop.abort();
      reject(new Error('e2e: the main process stopped answering its debugger'));
    };
    signal.addEventListener('abort', fail, listen);
    socket.addEventListener('close', fail, listen);
    socket.addEventListener(
      'message',
      ({ data }) => {
        const { result } = JSON.parse(String(data)) as {
          readonly result?: { readonly result?: { readonly value?: unknown } };
        };
        stop.abort();
        resolve(result?.result?.value);
      },
      listen,
    );
    const params = { expression, includeCommandLineAPI: true, returnByValue: true };
    socket.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params }));
  });
}

/** Waits until the window has loaded, then has the process announce its debugger. */
async function announceWhenLoaded(port: number, signal: AbortSignal): Promise<void> {
  const address = await debuggerAddress(port, signal);
  const socket = new WebSocket(address);
  await new Promise<void>((resolve, reject) => {
    socket.addEventListener('open', () => {
      resolve();
    });
    socket.addEventListener('error', () => {
      reject(new Error('e2e: the main process refused a debugger'));
    });
  });
  try {
    while ((await evaluate(socket, LOADED, signal)) !== true) await pause();
    await evaluate(socket, announce(address), signal);
  } finally {
    socket.close();
  }
}

/**
 * Runs `launch` with the switches that keep Playwright waiting, and lets it attach when the window
 * has loaded.
 *
 * @throws when the window did not load within `limitMs`, or when the launch itself fails.
 */
export async function launchLoaded<T>(
  launch: (switches: readonly string[]) => Promise<T>,
  limitMs: number,
): Promise<T> {
  const port = await freePort();
  const launched = launch([`--inspect=127.0.0.1:${String(port)}`, '--inspect-publish-uid=http']);
  const ended = new AbortController();
  launched.catch(() => {
    ended.abort();
  });
  const signal = AbortSignal.any([ended.signal, AbortSignal.timeout(limitMs)]);
  const [launchResult, loaded] = await Promise.allSettled([
    launched,
    announceWhenLoaded(port, signal),
  ]);
  // A launch that failed says more than a window that then never loaded.
  if (launchResult.status === 'rejected') throw launchResult.reason;
  if (loaded.status === 'rejected') throw loaded.reason;
  return launchResult.value;
}
