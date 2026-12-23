import { expect, test } from 'vitest';
import { SettingDefaults, SettingSchemas } from '../schemas/settings.ts';
import type { SettingKey } from '../schemas/settings.ts';
import { createMemorySettings } from './memory-settings.ts';
import { checkSettingsContract } from './settings-contract.ts';

test(
  'the in-memory adapter meets the Settings port contract and starts with the values it is given',
  { tags: ['format'] },
  async () => {
    expect(await checkSettingsContract(createMemorySettings())).toEqual([]);
    const settings = createMemorySettings({ 'dev.overlay.visible': true });
    expect(await settings.get('dev.overlay.visible')).toEqual({ ok: true, value: true });
  },
);

test('every default satisfies the schema of its key', { tags: ['format'] }, () => {
  for (const key of Object.keys(SettingSchemas) as SettingKey[]) {
    expect(SettingSchemas[key].safeParse(SettingDefaults[key]).success, key).toBe(true);
  }
});
