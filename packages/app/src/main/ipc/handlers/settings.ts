/**
 * The handlers of `settings:get` and `settings:set`, and the `settings:changed` event (M0 plan 2.7,
 * 7.4).
 *
 * @remarks
 * Owns: answering the two channels from the `Settings` port and telling the window of each stored key.
 * Does not own: storage (`../../storage/`), the schemas (`@miltiadis/domain`) or the sender check
 * (`../register.ts`).
 * Runs in: Electron main.
 *
 * A failed read or write is thrown, so registration reports it and answers `ipc.handler-failed`.
 */
import { ok, SettingSchemas, type SettingKey, type Settings } from '@miltiadis/domain';
import { settingsGet, settingsSet } from '../../../ipc-contract/settings.ts';
import type { RegisterChannel } from '../register.ts';

/** What the handlers need. */
export interface SettingsHandlerDeps {
  readonly settings: Settings;
  /** Sends `settings:changed` to the window. */
  readonly notify: (key: SettingKey) => void;
}

/** Registers the settings channels. */
export function registerSettingsHandlers(
  register: RegisterChannel,
  { settings, notify }: SettingsHandlerDeps,
): void {
  // The port calls this after each stored value, before `set` resolves.
  settings.subscribe(notify);
  register(settingsGet, async ({ key }) => {
    const stored = await settings.get(key);
    if (!stored.ok) throw stored.error;
    return ok({ value: stored.value });
  });
  register(settingsSet, async ({ key, value }) => {
    const written = await settings.set(key, SettingSchemas[key].parse(value));
    if (!written.ok) throw written.error;
    return ok({});
  });
}
