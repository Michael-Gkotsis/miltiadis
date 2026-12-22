/**
 * The one way a channel is served (M0 plan 7.4; STD-SEC-06; DB-16).
 *
 * @remarks
 * Owns: the only call of `ipcMain.handle`, and the order of the checks: sender, request, handler,
 * response.
 * Does not own: the sender rule (`sender.ts`), the schemas (`../../ipc-contract/`) or what a handler
 * does (`handlers/`).
 * Runs in: Electron main. It takes `ipcMain` as an argument, so a test needs no Electron.
 *
 * SECURITY: a refused call never reaches the handler. A report holds the channel name and the code
 * only, never the payload or an exception's text (STD-LOG-02).
 */
import { err } from '@miltiadis/domain';
import type { AnyChannel, RequestOf } from '../../ipc-contract/define-channel.ts';
import type { IpcError, IpcReply } from '../../ipc-contract/errors.ts';
import type { SenderCheck, SenderEvent } from './sender.ts';

/** The part of Electron's `ipcMain` that registration needs. */
export interface IpcMainPort {
  handle(
    channel: string,
    listener: (event: SenderEvent, request: unknown) => Promise<unknown>,
  ): void;
}

/** A refused or failed call, as reported to the log (`ipc.rejected`). */
export interface Rejection {
  readonly channel: string;
  readonly code: Exclude<IpcError['code'], 'user.cancelled'>;
}

/** What registration needs. */
export interface RegisterDeps {
  readonly ipcMain: IpcMainPort;
  readonly isAllowedSender: SenderCheck;
  /** Called for every refusal and failure. */
  readonly report: (rejection: Rejection) => void;
  /** Also hold each response to its schema: on in development, test and spike builds. */
  readonly validateResponses: boolean;
}

/** Serves `channel` with `handler`, which sees only a parsed request from an allowed sender. */
export type RegisterChannel = <C extends AnyChannel>(
  channel: C,
  handler: (request: RequestOf<C>) => Promise<IpcReply<C>> | IpcReply<C>,
) => void;

/** Makes the `registerChannel` of the main process. */
export function createRegisterChannel(deps: RegisterDeps): RegisterChannel {
  return (channel, handler) => {
    const refuse = (code: Rejection['code'], why: string) => {
      deps.report({ channel: channel.name, code });
      return err<IpcError>({ code, message: `${channel.name}: ${why}` });
    };

    deps.ipcMain.handle(channel.name, async (event, payload) => {
      if (!deps.isAllowedSender(event)) {
        return refuse('ipc.bad-sender', 'the sender is not the application window');
      }
      const request = channel.request.safeParse(payload);
      if (!request.success) return refuse('ipc.bad-request', 'the request breaks the contract');
      try {
        const reply = await handler(request.data as RequestOf<typeof channel>);
        if (
          deps.validateResponses &&
          reply.ok &&
          !channel.response.safeParse(reply.value).success
        ) {
          return refuse('ipc.handler-failed', 'the response breaks the contract');
        }
        return reply;
      } catch {
        return refuse('ipc.handler-failed', 'the handler failed');
      }
    });
  };
}
