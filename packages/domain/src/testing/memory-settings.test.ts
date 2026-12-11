import { expect, test } from 'vitest';
import { SettingDefaults, SettingSchemas } from '../schemas/settings.ts';
import type { SettingKey } from '../schemas/settings.ts';
import { createMemorySettings } from './memory-settings.ts';

test(
  'a setting has its default until it is set, and a refused value changes nothing',
  { tags: ['format'] },
  async () => {
    const settings = createMemorySettings();
    expect(await settings.get('ui.locale')).toEqual({ ok: true, value: 'en' });
    const bounds = await settings.get('window.bounds');
    expect(bounds).toEqual({ ok: true, value: SettingDefaults['window.bounds'] });

    expect((await settings.set('ui.locale', 'el')).ok).toBe(true);
    expect(await settings.get('ui.locale')).toEqual({ ok: true, value: 'el' });

    const tooSmall = { x: 0, y: 0, width: 799, height: 600, maximised: false };
    const refused = await settings.set('window.bounds', tooSmall);
    expect(refused.ok).toBe(false);
    if (!refused.ok)
      expect(refused.error).toMatchObject({ code: 'settings.invalid', field: 'window.bounds' });
    expect(await settings.get('window.bounds')).toEqual(bounds);
    const smallest = { x: 0, y: 0, width: 800, height: 600, maximised: false };
    expect((await settings.set('window.bounds', smallest)).ok).toBe(true);
  },
);

test('subscribers hear each stored key until they unsubscribe', { tags: ['format'] }, async () => {
  const settings = createMemorySettings({ 'dev.overlay.visible': true });
  expect(await settings.get('dev.overlay.visible')).toEqual({ ok: true, value: true });
  const heard: SettingKey[] = [];
  const stop = settings.subscribe((key) => heard.push(key));
  await settings.set('dev.overlay.visible', false);
  await settings.set('window.bounds', { x: 0, y: 0, width: 100, height: 100, maximised: false });
  stop();
  await settings.set('ui.locale', 'el');
  expect(heard).toEqual(['dev.overlay.visible']);
});

test('every default satisfies the schema of its key', { tags: ['format'] }, () => {
  for (const key of Object.keys(SettingSchemas) as SettingKey[]) {
    expect(SettingSchemas[key].safeParse(SettingDefaults[key]).success, key).toBe(true);
  }
});
