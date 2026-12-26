/**
 * The diagnostics journey (M0 plan 10.5): the dialog opens by key and by a press on the version label,
 * a quick probe writes a hardware profile and the export holds it.
 *
 * @remarks
 * Owns: the steps, and a copy of the profile where `MILTIADIS_PROBE_OUT` names a file
 * (`ci/full-check.sh`): the cloud machine's profile is the cloud-VM value of the derating factor
 * (M0 plan 4.9).
 *
 * The probe's buffers are capped at 512 MiB (M0 plan 10.5) and at 60 % of the free memory. Only an
 * end-to-end build takes the cap from a switch.
 */
import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HardwareProfile } from '@miltiadis/domain';
import { expectAccessible } from '../fixtures/accessibility.ts';
import { expect, test } from '../fixtures/app.ts';

const CAP_MIB = 512;
/** A quick probe takes under a minute on a desk; a busy machine drawing in software takes longer. */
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

  await test.step('Ctrl+Alt+D opens the dialog and Esc closes it', async () => {
    await page.keyboard.press('Control+Alt+KeyD');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  await test.step(`a ${input} press on the version label opens it`, async () => {
    await shell.press(page.getByRole('button', { name: /About and diagnostics/ }));
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('self-test pass');
    await expectAccessible(page);
  });

  await test.step('a quick probe runs to its end and writes the profile', async () => {
    await shell.press(dialog.getByRole('button', { name: 'Run quick probe' }));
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
    // The utility process reads ranges of the file straight into a shared Wasm memory (ADR-0041).
    expect(profile.rangedRead.nodeReadIntoShared).toBe(true);
    expect(profile.buffers.maxTotalSharedBytes).toBeLessThanOrEqual(CAP_MIB * 1024 * 1024);
    // Windows charges a shared Wasm memory when it is reserved (ADR-0041); Linux does not say.
    expect(profile.buffers.commitChargedOnReserve).toBe(process.platform === 'win32' ? true : null);
  });

  await test.step('the export holds the entries', async () => {
    // The save dialog is the system's: its answer is put in its place in main (as in `startup`).
    const target = join(shell.userData, '..', 'diagnostics.zip');
    await shell.app.evaluate(({ dialog: system }, filePath) => {
      system.showSaveDialog = () => Promise.resolve({ canceled: false, filePath });
    }, target);
    await shell.press(dialog.getByRole('button', { name: 'Export diagnostics' }));
    await expect(dialog).toContainText('Diagnostics exported.');
    expect(existsSync(target)).toBe(true);
    const zip = readFileSync(target);
    expect(ENTRIES.filter((name) => !zip.includes(name))).toEqual([]);
  });

  await test.step('Esc closes it, also when the control with the focus is gone', async () => {
    await page.evaluate(() => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    });
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  expect(await shell.problems()).toEqual({ violations: [], blocked: [], errors: [] });
  await shell.quit();
});
