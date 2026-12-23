import { checkSettingsContract, createMemorySettings } from '@miltiadis/domain/testing';
import type { SettingKey } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { createBridge, type IpcRendererPort } from '../../../preload/bridge.ts';
import { createApi } from './index.ts';

/**
 * A stand-in for main behind the real preload bridge: it keeps settings in memory and, like main,
 * sends the event before it answers.
 */
function loopback(): IpcRendererPort {
  const store = createMemorySettings();
  const listeners = new Set<(event: unknown, payload: unknown) => void>();
  return {
    invoke: async (channel, request) => {
      const { key, value } = request as { key: SettingKey; value?: never };
      if (channel === 'settings:get') {
        const got = await store.get(key);
        return got.ok ? { ok: true, value: { value: got.value } } : got;
      }
      if (channel !== 'settings:set') throw new Error(`no handler for ${channel}`);
      await store.set(key, value as never);
      for (const listener of listeners) listener({}, { key });
      return { ok: true, value: {} };
    },
    on: (_channel, listener) => listeners.add(listener),
    removeListener: (_channel, listener) => listeners.delete(listener),
  };
}

test('the IPC adapter meets the Settings port contract', { tags: ['format'] }, async () => {
  const { settings } = createApi(createBridge(loopback()));
  expect(await checkSettingsContract(settings)).toEqual([]);
});

test(
  'a rejected call and a reply that breaks the contract come back as typed errors, never as exceptions',
  { tags: ['format'] },
  async () => {
    const answering = (answer: () => Promise<unknown>) =>
      createApi(createBridge({ invoke: answer, on: () => 0, removeListener: () => 0 }));
    const failed = { ok: false, error: { code: 'ipc.handler-failed' } };

    const unhandled = answering(() => Promise.reject(new Error("No handler for 'probe:begin'")));
    expect(await unhandled.probe.begin()).toMatchObject(failed);
    expect(await unhandled.settings.get('ui.locale')).toMatchObject(failed);

    const wrong = answering(() =>
      Promise.resolve({ ok: true, value: { sinceProcessStartMs: '1' } }),
    );
    expect(await wrong.perf.mark('shell-mounted', 1)).toMatchObject(failed);

    // The envelope is right but the stored value is not one this key may hold.
    const stale = answering(() => Promise.resolve({ ok: true, value: { value: 'fr' } }));
    expect(await stale.settings.get('ui.locale')).toMatchObject({
      ok: false,
      error: { code: 'settings.invalid', field: 'ui.locale' },
    });
  },
);
