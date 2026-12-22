/**
 * The `Settings` port over the bridge (M0 plan 2.6, 7.5; DB-46).
 *
 * @remarks
 * Owns: `createIpcSettings`, the IPC adapter of `Settings`, held to the same port suite as the
 * in-memory and SQL adapters.
 * Does not own: the port and the schemas (`@miltiadis/domain`) or storage (main, M00-T15).
 * Runs in: Electron renderer.
 *
 * A failed call is a `DataError` that carries the IPC code, because the port's error type is
 * `DataError`.
 */
import {
  DataError,
  err,
  ok,
  SettingSchemas,
  type SettingKey,
  type Settings,
  type SettingValue,
} from '@miltiadis/domain';
import { settingsChanged, settingsGet, settingsSet } from '../../../ipc-contract/settings.ts';
import type { Bridge } from '../../../preload/bridge.ts';
import { receive } from './receive.ts';

/** Parses `value` with the schema of `key`. */
function parse<K extends SettingKey>(key: K, value: unknown) {
  const parsed = SettingSchemas[key].safeParse(value);
  // SAFETY: the schema of `key` accepted the value, so it has that key's type.
  return parsed.success
    ? ok(parsed.data as SettingValue<K>)
    : err(new DataError('settings.invalid', { field: key }));
}

/** Makes the `Settings` that talks to main through `bridge`. */
export function createIpcSettings(bridge: Bridge): Settings {
  return {
    async get(key) {
      const reply = await receive(settingsGet, () => bridge.settings.get(key));
      return reply.ok
        ? parse(key, reply.value.value)
        : err(new DataError(reply.error.code, { field: key }));
    },
    async set(key, value) {
      const parsed = parse(key, value);
      if (!parsed.ok) return parsed;
      const reply = await receive(settingsSet, () => bridge.settings.set(key, parsed.value));
      return reply.ok ? ok(undefined) : err(new DataError(reply.error.code, { field: key }));
    },
    subscribe(listener) {
      return bridge.settings.onChanged((key) => {
        const known = settingsChanged.payload.safeParse({ key });
        if (known.success) listener(known.data.key);
      });
    },
  };
}
