import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { CHANNEL_NAMES } from '../ipc-contract/names.ts';
import { createBridge, type IpcRendererPort } from './bridge.ts';

/** A renderer IPC that records what the bridge asks of it. */
function fakeIpc() {
  const calls: string[] = [];
  const invoked: string[] = [];
  const listeners = new Set<(event: unknown, payload: unknown) => void>();
  const ipc: IpcRendererPort = {
    invoke: (channel, request) => {
      invoked.push(channel);
      const fields = Object.keys(request as object).join(', ');
      calls.push(`invoke \`${channel}\` with \`{${fields === '' ? '' : ` ${fields} `}}\``);
      return Promise.resolve(undefined);
    },
    on: (channel, listener) => {
      calls.push(`listen to \`${channel}\``);
      listeners.add(listener);
    },
    removeListener: (_channel, listener) => listeners.delete(listener),
  };
  return { ipc, calls, invoked, listeners };
}

test(
  'the bridge is frozen, has one function per channel, gives the page no event object and matches its API report',
  { tags: ['security'] },
  async () => {
    const { ipc, calls, invoked, listeners } = fakeIpc();
    const lines: string[] = [];
    const walk = (value: unknown, path: string): void => {
      if (typeof value === 'function') {
        const before = calls.length;
        const call = value as (...args: unknown[]) => unknown;
        call(/\.on[A-Z]\w*$/.test(path) ? () => undefined : 'a', 1, {});
        lines.push(`- \`bridge.${path}\`: ${calls.slice(before).join(', ')}`);
        return;
      }
      expect.soft(Object.isFrozen(value), `bridge.${path} is frozen`).toBe(true);
      for (const [key, child] of Object.entries(value as object)) {
        walk(child, path === '' ? key : `${path}.${key}`);
      }
    };
    const bridge = createBridge(ipc, () => '/where/it/lies');
    walk(bridge, '');
    expect([...invoked].sort()).toEqual(Object.values(CHANNEL_NAMES).sort());

    listeners.clear();
    const heard: unknown[][] = [];
    const stop = bridge.settings.onChanged((...args: unknown[]) => heard.push(args));
    for (const listener of listeners) listener({ sender: ipc }, { key: 'ui.locale' });
    expect(heard).toEqual([['ui.locale']]);
    stop();
    expect(listeners.size).toBe(0);

    // With `CI=true` a missing or stale report fails; `vitest run -u` rewrites it, and review sees it.
    const report = [
      '# API report: `window.bridge`',
      '',
      'Everything the preload gives the page (STD-SEC-07, STD-CMT-18). Written by',
      '`src/preload/bridge.test.ts`, which fails when this file is stale. After a wanted change run',
      '`pnpm exec vitest run packages/app/src/preload -u`. A new line needs the owner.',
      '',
      ...lines,
      '',
    ].join('\n');
    await expect(report).toMatchFileSnapshot('../../etc/app-bridge.api.md');
  },
);

test(
  'the preload loads only electron, its own files and the channel names, so it runs sandboxed',
  { tags: ['security'] },
  () => {
    const dir = import.meta.dirname;
    const sources = readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'));
    const imported = [...sources, '../ipc-contract/names.ts'].flatMap((file) =>
      [
        ...readFileSync(join(dir, file), 'utf8').matchAll(
          /^(?!import type).*?(?:\bfrom |\bimport\(|\brequire\()['"]([^'"]+)['"]|^import ['"]([^'"]+)['"]/gm,
        ),
      ].map((match) => match[1] ?? match[2]),
    );
    expect([...new Set(imported)].sort()).toEqual([
      '../ipc-contract/names.ts',
      './bridge.ts',
      'electron',
    ]);
  },
);
