/**
 * The settings channels and the settings event (M0 plan 7.4).
 *
 * @remarks
 * Owns: `settings:get`, `settings:set` and `settings:changed`.
 * Does not own: the keys and value schemas (`@miltiadis/domain`), or storing and answering (M00-T15).
 * Runs in: Electron main and renderer. No DOM, no Node imports.
 */
import { SettingSchemas, type SettingKey } from '@miltiadis/domain';
import * as z from 'zod/mini';
import { defineChannel } from './define-channel.ts';
import { CHANNEL_NAMES, EVENT_NAMES } from './names.ts';

const Key = z.enum(Object.keys(SettingSchemas) as SettingKey[]);

/**
 * `settings:get`. The value is `unknown` here and each side parses it with the schema of its key:
 * main before it answers (M00-T15), the renderer's adapter when it reads the reply.
 */
export const settingsGet = defineChannel({
  name: CHANNEL_NAMES.settingsGet,
  request: z.strictObject({ key: Key }),
  response: z.strictObject({ value: z.unknown() }),
});

/** `settings:set`. A value that breaks the schema of its key is a bad request. */
export const settingsSet = defineChannel({
  name: CHANNEL_NAMES.settingsSet,
  request: z.strictObject({ key: Key, value: z.unknown() }).check(
    z.refine(({ key, value }) => SettingSchemas[key].safeParse(value).success, {
      path: ['value'],
      error: 'the value breaks the schema of its key',
    }),
  ),
  response: z.strictObject({}),
});

/** The event main sends to the window after a setting is stored. */
export const settingsChanged = Object.freeze({
  name: EVENT_NAMES.settingsChanged,
  payload: z.strictObject({ key: Key }),
});
