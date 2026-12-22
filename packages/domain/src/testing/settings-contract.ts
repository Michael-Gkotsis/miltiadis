/**
 * The `Settings` port suite (M0 plan 10.1; `test-strategy.md` Rule 3: one contract suite per port,
 * run against every adapter).
 *
 * @remarks
 * Owns: `checkSettingsContract`, the contract every `Settings` adapter meets. Like the `Hasher` suite
 * it returns findings instead of asserting, so it runs in any runtime.
 * Does not own: the adapters (in memory here; over IPC in `app`'s renderer, M00-T14; over SQL in
 * `app`'s main, M00-T15).
 * Runs in: every runtime (tests and tools). No DOM, no Node imports.
 *
 * @see docs/plans/M00-foundations.md sections 3.6 and 10.1
 */
import type { Settings } from '../ports/settings.ts';
import { SettingDefaults } from '../schemas/settings.ts';
import type { SettingKey } from '../schemas/settings.ts';

/** Whether two plain values are equal, whatever the order of their keys. */
function same(a: unknown, b: unknown): boolean {
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return a === b;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) =>
      same((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]),
    )
  );
}

/**
 * Checks one `Settings` that holds nothing yet. Returns one line per failure; an empty list means
 * the adapter meets the contract.
 *
 * The contract: (1) a key nobody set has its default; (2) a stored value is read back; (3) a value
 * that breaks its schema is refused with `settings.invalid` naming the key, and changes nothing; the
 * smallest valid window is accepted; (4) a subscriber hears each stored key, not a refused one, and
 * nothing after it unsubscribes.
 */
export async function checkSettingsContract(settings: Settings): Promise<string[]> {
  const findings: string[] = [];
  const expectValue = async (key: SettingKey, value: unknown, what: string): Promise<void> => {
    const got = await settings.get(key);
    if (!got.ok || !same(got.value, value)) findings.push(`${what}: got ${JSON.stringify(got)}`);
  };
  const heard: SettingKey[] = [];
  const stop = settings.subscribe((key) => heard.push(key));
  const stored = async (ok: Promise<{ readonly ok: boolean }>, what: string): Promise<void> => {
    if (!(await ok).ok) findings.push(`${what} was refused`);
  };

  const bounds = SettingDefaults['window.bounds'];
  await expectValue('ui.locale', 'en', 'the default of ui.locale');
  await expectValue('window.bounds', bounds, 'the default of window.bounds');

  await stored(settings.set('ui.locale', 'el'), 'ui.locale el');
  await expectValue('ui.locale', 'el', 'ui.locale after it was set');

  const tooSmall = { x: 0, y: 0, width: 799, height: 600, maximised: false };
  const refused = await settings.set('window.bounds', tooSmall);
  if (
    refused.ok ||
    refused.error.code !== 'settings.invalid' ||
    refused.error.field !== 'window.bounds'
  ) {
    findings.push(`a window 799 wide was not refused by key: ${JSON.stringify(refused)}`);
  }
  await expectValue('window.bounds', bounds, 'window.bounds after a refused value');

  const smallest = { x: 0, y: 0, width: 800, height: 600, maximised: false };
  await stored(settings.set('window.bounds', smallest), 'the smallest window');
  await expectValue('window.bounds', smallest, 'window.bounds after it was set');

  stop();
  await stored(settings.set('dev.overlay.visible', true), 'dev.overlay.visible');
  if (heard.join() !== 'ui.locale,window.bounds') {
    findings.push(`the subscriber heard ${JSON.stringify(heard)}, not the two stored keys`);
  }
  return findings;
}
