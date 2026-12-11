/**
 * The in-memory `Settings` adapter for tests and development tools (M0 plan 7.1).
 *
 * @remarks
 * Owns: `createMemorySettings`, a `Settings` that keeps its values in a map, checks them against the
 * same schemas as the real adapters and gives the default for a key nobody set.
 * Does not own: the port (`../ports/settings.ts`) or the SQL and IPC adapters (M00-T14, M00-T15).
 * Runs in: every runtime. No DOM, no Node imports. Never used in production code.
 *
 * Pattern: Ports and adapters (STD-PAT-06); one of the three adapters that the port suite covers.
 */
import { DataError } from '../core/errors.ts';
import { err, ok } from '../core/result.ts';
import type { Result } from '../core/result.ts';
import type { Settings, SettingsError } from '../ports/settings.ts';
import { SettingDefaults, SettingSchemas } from '../schemas/settings.ts';
import type { SettingKey, SettingValue } from '../schemas/settings.ts';

/** The values to start with; a key left out has its default. */
export type MemorySettingsInit = { readonly [K in SettingKey]?: SettingValue<K> };

/**
 * Makes an in-memory `Settings`. `get` returns a fresh copy, so a caller cannot change what is
 * stored; `set` refuses a value that breaks the key's schema and notifies subscribers after a change.
 */
export function createMemorySettings(initial: MemorySettingsInit = {}): Settings {
  const stored = new Map<SettingKey, unknown>();
  for (const key of Object.keys(SettingSchemas) as SettingKey[]) {
    const value = initial[key];
    if (value !== undefined) stored.set(key, value);
  }
  const listeners = new Set<(key: SettingKey) => void>();

  return {
    get<K extends SettingKey>(key: K): Promise<Result<SettingValue<K>, SettingsError>> {
      const parsed = SettingSchemas[key].safeParse(stored.get(key) ?? SettingDefaults[key]);
      return Promise.resolve(
        parsed.success
          ? ok(parsed.data as SettingValue<K>)
          : err(new DataError('settings.invalid', { field: key })),
      );
    },
    set<K extends SettingKey>(
      key: K,
      value: SettingValue<K>,
    ): Promise<Result<void, SettingsError>> {
      const parsed = SettingSchemas[key].safeParse(value);
      if (!parsed.success)
        return Promise.resolve(err(new DataError('settings.invalid', { field: key })));
      stored.set(key, parsed.data);
      for (const listener of [...listeners]) listener(key);
      return Promise.resolve(ok(undefined));
    },
    subscribe(listener: (key: SettingKey) => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
