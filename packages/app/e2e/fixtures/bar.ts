/**
 * The bar at the top: opening its cards and pressing what stands in them.
 *
 * @remarks
 * Owns: the way to a function through the word that it stands under, as a planner goes.
 * Does not own: the lists at the left (`pack.ts`), or what a function does.
 * Runs in: the test runner.
 */
import { expect, type Locator, type Page } from '@playwright/test';
import type { Shell } from './app.ts';

export type CardName = 'Project' | 'Draw' | 'Measure' | 'View' | 'Map data' | 'Export';
type Hand = Pick<Shell, 'page' | 'press'>;

/** Opens the card under a word, unless it is open, and gives it. */
export async function openCard({ page, press }: Hand, name: CardName): Promise<Locator> {
  const words = page.getByRole('toolbar', { name: 'Functions' });
  const word = words.getByRole('button', { name, exact: true });
  if ((await word.getAttribute('aria-expanded')) !== 'true') await press(word);
  const card = page.getByRole('region', { name, exact: true });
  await expect(card).toBeVisible();
  return card;
}

/** Presses what stands under a word. */
export async function pressInCard(
  hand: Hand,
  card: CardName,
  name: string | RegExp,
): Promise<void> {
  const from = await openCard(hand, card);
  await hand.press(from.getByRole('button', { name }));
}

/** Puts an open card away by its word. */
export async function closeCard({ page, press }: Hand): Promise<void> {
  const words = page.getByRole('toolbar', { name: 'Functions' });
  await press(words.getByRole('button', { expanded: true }));
  await expect(words.getByRole('button', { expanded: true })).toHaveCount(0);
}

/** The button of the tool in hand, or of the one that was in hand last. */
export const toolChip = (page: Page, name: string): Locator =>
  page.getByRole('button', { name: `Tool: ${name}`, exact: true });

/** Waits until the ground can be asked. */
export async function terrainToolsReady(hand: Hand): Promise<void> {
  const card = await openCard(hand, 'Measure');
  await expect(card.getByRole('button', { name: /^Viewshed \(/ })).toBeEnabled({ timeout: 20_000 });
  await closeCard(hand);
}
