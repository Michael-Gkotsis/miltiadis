/**
 * The diagnostics journey (M0 plan 10.5): the dialog opens by key and by a press on the version label,
 * a quick probe writes a hardware profile and the export holds it.
 *
 * @remarks
 * Owns: the steps, and a copy of the profile for CI where `MILTIADIS_PROBE_OUT` names a file: a runner's
 * profile is the cloud-VM value of the derating factor (M0 plan 4.9).
 *
 * The probe's buffers are capped at 512 MiB, which only an end-to-end build takes from a switch.
 */
import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HardwareProfile } from '@miltiadis/domain';
import type { Locator } from '@playwright/test';
import { expectAccessible } from '../fixtures/accessibility.ts';
import { expect, test } from '../fixtures/app.ts';

const CAP_MIB = 512;
/** A quick probe takes under a minute on a desk; a busy CI runner drawing in software takes longer. */
const PROBE_MS = 240_000;
const ENTRIES = [
  'README.txt',
  'build-manifest.json',
  'hardware-profile.json',
  'diagnostics/app-1.jsonl',
];

test('diagnostics: a quick probe writes a profile that the export holds @journey @touch', async ({
  launch,
  input,
}) => {
  test.setTimeout(PROBE_MS + 90_000);
  const shell = await launch({ switches: [`--probe-cap-mib=${String(CAP_MIB)}`] });
  const { page } = shell;
  const dialog = page.getByRole('dialog', { name: 'About and diagnostics' });
  const press = async (target: Locator): Promise<void> => {
    if (input === 'mouse') {
      await target.click();
      return;
    }
    await expect(target).toBeEnabled();
    const box = await target.boundingBox();
    if (box === null) throw new Error('e2e: nothing to tap');
    await shell.touch().tap({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
  };

  await test.step('Ctrl+Alt+D opens the dialog and Esc closes it', async () => {
    await page.keyboard.press('Control+Alt+KeyD');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  await test.step(`a ${input} press on the version label opens it`, async () => {
    await press(page.getByRole('button', { name: /About and diagnostics/ }));
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('self-test pass');
    await expectAccessible(page);
  });

  await test.step('a quick probe runs to its end and writes the profile', async () => {
    await press(dialog.getByRole('button', { name: 'Run quick probe' }));
    await expect(dialog.getByRole('button', { name: 'Cancel probe' })).toBeVisible();
    await expect(dialog.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100', {
      timeout: PROBE_MS,
    });
    await expectAccessible(page);
    const file = join(shell.userData, 'hardware-profile.json');
    const profile = HardwareProfile.parse(JSON.parse(readFileSync(file, 'utf8')));
    const copy = process.env['MILTIADIS_PROBE_OUT'];
    if (copy !== undefined) copyFileSync(file, copy);
    expect(profile.app.flavour).toBe('e2e');
    expect(profile.sustained).toEqual({ status: 'not-run', reason: 'quick-mode' });
    expect(profile.buffers.maxTotalSharedBytes).toBeLessThanOrEqual(CAP_MIB * 1024 * 1024);
  });

  await test.step('the export holds the entries', async () => {
    // The save dialog is the system's: its answer is put in its place in main (as in `startup`).
    const target = join(shell.userData, '..', 'diagnostics.zip');
    await shell.app.evaluate(({ dialog: system }, filePath) => {
      system.showSaveDialog = () => Promise.resolve({ canceled: false, filePath });
    }, target);
    await press(dialog.getByRole('button', { name: 'Export diagnostics' }));
    await expect(dialog).toContainText('Diagnostics exported.');
    expect(existsSync(target)).toBe(true);
    const zip = readFileSync(target);
    expect(ENTRIES.filter((name) => !zip.includes(name))).toEqual([]);
  });

  expect(await shell.problems()).toEqual({ violations: [], blocked: [], errors: [] });
  await shell.quit();
});
