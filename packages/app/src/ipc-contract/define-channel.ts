/**
 * The shape of a channel declaration (M0 plan 7.4; STD-SEC-06).
 *
 * @remarks
 * Owns: `Channel`, `defineChannel` and the types that read a request or a response from a channel.
 * Does not own: registration and the sender check (`../main/ipc/`).
 * Runs in: Electron main and renderer. No DOM, no Node imports.
 */
import type * as z from 'zod/mini';
import type { ChannelName } from './names.ts';

/** One request channel: its name and the schemas that both ends hold its two messages to. */
export interface Channel<
  N extends ChannelName,
  Req extends z.ZodMiniType,
  Res extends z.ZodMiniType,
> {
  readonly name: N;
  readonly request: Req;
  readonly response: Res;
}

/** Any declared channel. */
export type AnyChannel = Channel<ChannelName, z.ZodMiniType, z.ZodMiniType>;

/** The request of channel `C`, after parsing. */
export type RequestOf<C extends AnyChannel> = z.infer<C['request']>;

/** The response value of channel `C`. */
export type ResponseOf<C extends AnyChannel> = z.infer<C['response']>;

/** Declares a channel; the value is frozen, so no code can swap a schema later. */
export function defineChannel<
  N extends ChannelName,
  Req extends z.ZodMiniType,
  Res extends z.ZodMiniType,
>(channel: Channel<N, Req, Res>): Channel<N, Req, Res> {
  return Object.freeze(channel);
}
