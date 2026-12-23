/**
 * The `Settings` port over the catalogue database (M0 plan 2.6, 3.6; DB-46).
 *
 * @remarks
 * Owns: the typed adapter, `createSettings`: defaults, the check of each value against its key's
 * schema, and the subscribers. It works over `SettingsRows`, the stored JSON by key, which is the
 * table (`createSqlSettingsRows`, in the database thread) or the messages to that thread
 * (`../client.ts`, in main), so SQL text never crosses the thread.
 * Does not own: the keys and value schemas (`@miltiadis/domain`) or opening the database.
 * Runs in: the database thread (the rows) and Electron main (the adapter). It reads no clock.
 */
import {
  DataError,
  err,
  ok,
  SettingDefaults,
  SettingSchemas,
  type SettingKey,
  type Settings,
  type SettingValue,
} from '@miltiadis/domain';
import type { SqlDriver } from '../driver.ts';
import { bindQuery } from '../queries/define-query.ts';
import { selectSetting, upsertSetting } from '../queries/settings.ts';

/** The stored settings: one JSON text per key. A call that fails rejects. */
export interface SettingsRows {
  read(key: SettingKey): Promise<string | undefined>;
  write(key: SettingKey, json: string, nowMs: number): Promise<void>;
}

/** The rows in the `setting` table. */
export function createSqlSettingsRows(
  driver: SqlDriver,
  options: { readonly validateRows: boolean },
): SettingsRows {
  const select = bindQuery(selectSetting, driver.prepare(selectSetting.sql), options.validateRows);
  const upsert = bindQuery(upsertSetting, driver.prepare(upsertSetting.sql), options.validateRows);
  return {
    read: (key) =>
      new Promise((resolve) => {
        resolve(select.get(key)?.value);
      }),
    write: (key, json, nowMs) =>
      new Promise((resolve) => {
        upsert.run(key, json, nowMs);
        resolve();
      }),
  };
}

/** The value of a stored JSON text, or `undefined` when it breaks the schema of `key`. */
export function parseStoredSetting<K extends SettingKey>(
  key: K,
  json: string,
): SettingValue<K> | undefined {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    return undefined;
  }
  const parsed = SettingSchemas[key].safeParse(value);
  // SAFETY: the schema of `key` accepted the value, so it has that key's type.
  return parsed.success ? (parsed.data as SettingValue<K>) : undefined;
}

/** What the adapter needs besides the rows. */
export interface SettingsDeps {
  /** The wall clock, Unix epoch milliseconds. */
  readonly now: () => number;
  /** Called with the key of a stored value that breaks its schema (`storage.rebuilt`). */
  readonly reportInvalid: (key: SettingKey) => void;
}

/** Makes the `Settings` over `rows`. */
export function createSettings(rows: SettingsRows, deps: SettingsDeps): Settings {
  const listeners = new Set<(key: SettingKey) => void>();
  return {
    async get<K extends SettingKey>(key: K) {
      // SAFETY: the registry holds, for each key, a default of that key's type.
      const fallback = SettingDefaults[key] as SettingValue<K>;
      let json: string | undefined;
      try {
        json = await rows.read(key);
      } catch (cause) {
        return err(new DataError('settings.read-failed', { field: key }, { cause }));
      }
      if (json === undefined) return ok(fallback);
      const value = parseStoredSetting(key, json);
      if (value === undefined) deps.reportInvalid(key);
      return ok(value ?? fallback);
    },
    async set(key, value) {
      const parsed = SettingSchemas[key].safeParse(value);
      if (!parsed.success) return err(new DataError('settings.invalid', { field: key }));
      try {
        await rows.write(key, JSON.stringify(parsed.data), deps.now());
      } catch (cause) {
        return err(new DataError('settings.write-failed', { field: key }, { cause }));
      }
      for (const listener of listeners) listener(key);
      return ok(undefined);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
