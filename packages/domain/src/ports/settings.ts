/**
 * The `Settings` port: typed access to the application settings (M0 plan 2.5, 7.1; DB-46).
 *
 * @remarks
 * Owns: the `Settings` interface and `SettingsError`.
 * Does not own: the keys and value schemas (`../schemas/settings.ts`) or any adapter. The SQL
 * adapter lives in `app` main (M00-T15), the IPC adapter in the renderer (`shared/api`, M00-T14) and
 * the in-memory adapter in `../testing/memory-settings.ts`.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * Pattern: Ports and adapters (STD-PAT-06). Every adapter must pass the one port suite (M0 plan 10.1).
 *
 * @see docs/plans/M00-foundations.md sections 3.6 and 7.1
 */
import type { Result } from '../core/result.ts';
import type { DataError } from '../core/errors.ts';
import type { SettingKey, SettingValue } from '../schemas/settings.ts';

/** What a settings call returns when it fails: a value or a stored row that breaks its schema. */
export type SettingsError = DataError;

/** Typed settings: one value per key, always valid. */
export interface Settings {
  /** The stored value of `key`, or its default when nothing valid is stored. */
  get<K extends SettingKey>(key: K): Promise<Result<SettingValue<K>, SettingsError>>;
  /** Stores `value` under `key`. A value that breaks the schema is refused and nothing changes. */
  set<K extends SettingKey>(key: K, value: SettingValue<K>): Promise<Result<void, SettingsError>>;
  /** Calls `listener` with the key after each successful `set`; returns the function that stops it. */
  subscribe(listener: (key: SettingKey) => void): () => void;
}
