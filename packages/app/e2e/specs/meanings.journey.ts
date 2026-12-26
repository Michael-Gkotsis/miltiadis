/**
 * The journey of the planner's own types (ADR-0074): a planner makes a type with a look and a meaning,
 * draws with it, reads what the drawing means, changes the type and sees its drawings change, and reads
 * the signs of the map.
 *
 * @remarks
 * No official meaning is given yet: the card has to say so, and never to show a planner's words as one.
 */
import { expectAccessible } from '../fixtures/accessibility.ts';
import { expect, test } from '../fixtures/app.ts';
import { openCard, toolChip } from '../fixtures/bar.ts';
import { LANDMARKS, openPack, pointOf } from '../fixtures/pack.ts';

test('meanings: own types of drawings, and the card that says what each means @journey @touch', async ({
  launch,
}, info) => {
  const shell = await launch();
  const { page, press, pressAt, drag } = shell;
  const map = await openPack(shell);
  const alpha = await pointOf(map, LANDMARKS.alpha);
  const bravo = await pointOf(map, LANDMARKS.bravo);
  const chosen = page.getByRole('region', { name: 'The chosen drawing' });
  const card = page.getByRole('region', { name: 'What it means' });
  const palette = page.getByRole('region', { name: 'Draw', exact: true });
  const openPalette = () => openCard(shell, 'Draw');
  const look = async (name: string): Promise<void> => {
    await page.screenshot({ path: info.outputPath(`${name}.png`) });
  };

  await test.step('a new type has a name, a meaning and a look', async () => {
    await openPalette();
    await press(palette.getByRole('button', { name: 'New type…' }));
    const dialog = page.getByRole('dialog', { name: 'New type' });
    await press(dialog.getByRole('button', { name: 'Keep the type' }));
    await expect(dialog.getByText('A type needs a name.')).toBeVisible();
    await dialog.getByRole('textbox', { name: 'Name' }).fill('Planned way');
    await dialog.getByRole('textbox', { name: 'What it means' }).fill('A way we mean to take.');
    await press(dialog.getByRole('button', { name: /^Line: Solid/ }));
    await press(page.getByRole('dialog', { name: 'Line of Type' }).getByText('Dashed'));
    await page.keyboard.press('Escape');
    await expectAccessible(page);
    await look('type');
    await press(dialog.getByRole('button', { name: 'Keep the type' }));
    await expect(dialog).toBeHidden();
  });

  await test.step('what is drawn with it has its look, and the card says what it means', async () => {
    await openPalette();
    await look('palette');
    await press(palette.getByRole('button', { name: /^Planned way/ }));
    // Put down and taken up again in the bar, it is still the planner's type.
    const inHand = toolChip(page, 'Planned way');
    for (const isOn of ['false', 'true']) {
      await press(inHand);
      await expect(inHand).toHaveAttribute('aria-pressed', isOn);
    }
    await drag(alpha, bravo);
    await page.keyboard.press('v');
    await pressAt({ x: (alpha.x + bravo.x) / 2, y: (alpha.y + bravo.y) / 2 });
    await press(chosen.getByRole('button', { name: 'What it means' }));
    await expect(chosen).toContainText('Line 1');
    await expect(card).toContainText('Planned way');
    await expect(card).toContainText('A way we mean to take. Your own type.');
    await expect(card).toContainText('Line: Dashed');
    await expect(card).toContainText('No official meaning given yet');
    await expectAccessible(page);
    await look('card');
  });

  await test.step('changed, the type changes its drawings, and one undo takes both back', async () => {
    await press(chosen.getByRole('button', { name: 'Change the type…' }));
    const dialog = page.getByRole('dialog', { name: 'Change a type' });
    await dialog.getByRole('textbox', { name: 'What it means' }).fill('Cut by snow.');
    await press(dialog.getByRole('button', { name: /^Line: Dashed/ }));
    await press(page.getByRole('dialog', { name: 'Line of Type' }).getByText('Dotted'));
    await page.keyboard.press('Escape');
    await press(dialog.getByRole('button', { name: 'Keep the type' }));
    await expect(card).toContainText('Line: Dotted');
    await expect(card).toContainText('Cut by snow.');
    await press(page.getByRole('button', { name: /^Undo/ }));
    await expect(card).toContainText('Line: Dashed');
    await expect(card).toContainText('A way we mean to take.');
  });

  await test.step('the signs of the map are in the same card', async () => {
    await press(card.getByRole('button', { name: 'Signs of the map' }));
    await expect(card).toContainText('Index contour');
    await expectAccessible(page);
    await look('signs');
    await press(card.getByRole('button', { name: 'Close' }));
    await expect(card).toBeHidden();
  });

  expect(await shell.problems()).toEqual({ violations: [], blocked: [], errors: [] });
  await shell.quit();
});
