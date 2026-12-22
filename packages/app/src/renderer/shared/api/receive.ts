/**
 * Turning what the bridge gives back into a typed `Result` (M0 plan 7.4, 7.5).
 *
 * @remarks
 * Owns: `receive`: parsing a reply against its channel, and the errors for a reply that never came
 * or breaks the contract.
 * Does not own: the typed clients (`index.ts`, `settings.ts`).
 * Runs in: Electron renderer.
 */
import { err } from '@miltiadis/domain';
import type { AnyChannel } from '../../../ipc-contract/define-channel.ts';
import { replySchema, type IpcError, type IpcReply } from '../../../ipc-contract/errors.ts';

/**
 * Sends a call and parses its reply. It never rejects: a call that main refuses to carry (no handler
 * for the channel, or an argument that cannot be copied) and a reply that does not parse are both
 * `ipc.handler-failed`.
 */
export async function receive<C extends AnyChannel>(
  channel: C,
  send: () => Promise<unknown>,
): Promise<IpcReply<C>> {
  const failed = (why: string): IpcReply<C> =>
    err<IpcError>({ code: 'ipc.handler-failed', message: `${channel.name}: ${why}` });
  let raw: unknown;
  try {
    raw = await send();
  } catch {
    return failed('the call got no reply');
  }
  const reply = replySchema(channel.response).safeParse(raw);
  // SAFETY: the schema of this channel has just accepted the value.
  return reply.success ? (reply.data as IpcReply<C>) : failed('the reply breaks the contract');
}
