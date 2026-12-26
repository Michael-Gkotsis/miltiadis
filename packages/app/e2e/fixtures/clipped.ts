/**
 * The walker for clipped text: what a page shows of its words, in the window as it is (M2 T155).
 *
 * @remarks
 * Owns: finding text that a box cuts off, that stands out of its button or that leaves the window.
 * Does not own: which screens it is run on: `expectAccessible` calls it on each.
 * Runs in: Node 24 (Playwright's runner); `findClipped` in the page.
 *
 * What can be scrolled down to is not cut off. A text that ends in dots, such as a planner's name for a
 * thing, needs a `title` that holds the whole of it.
 */
import { expect, type Page } from '@playwright/test';
import type { Bridge } from '../../src/preload/bridge.ts';

/** The texts that are not whole, each with what cuts it. Self-contained: it runs in the page. */
function findClipped(): string[] {
  const CONTROL = 'button, [role="button"], [role="switch"], [role="option"], [role="menuitem"], a';
  // Half a pixel of rounding, and the side bearing of a slanted letter.
  const SLACK_PX = 1.5;
  // The box of a text is higher than its letters, and may be higher than its line.
  const SLACK_Y_PX = 4;
  const found = new Set<string>();
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = texts.nextNode(); node !== null; node = texts.nextNode()) {
    const words = node.textContent?.trim() ?? '';
    const holder = node.parentElement;
    if (words === '' || holder?.checkVisibility({ visibilityProperty: true }) !== true) continue;
    if (holder.closest('svg, canvas, script, style') !== null) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const text = range.getBoundingClientRect();
    if (text.width === 0) continue;
    const tell = (why: string): void => void found.add(`${why}: “${words}”`);
    const isWhole = (box: Element): boolean =>
      (box.closest('[title]')?.getAttribute('title') ?? '').includes(words);
    let canScroll = false;
    let isHidden = false;
    // Such as the number beside a point: it stands where it is put.
    let isPlaced = false;
    for (
      let box: Element | null = holder;
      box !== null && box !== document.body;
      box = box.parentElement
    ) {
      const { overflowX, overflowY, textOverflow, clipPath, position } = getComputedStyle(box);
      const edge = box.getBoundingClientRect();
      // Only read aloud, or below: whole in its title.
      if (clipPath !== 'none' || (edge.width <= 1 && edge.height <= 1)) isHidden = true;
      if (/auto|scroll/.test(overflowY)) canScroll = true;
      if (isHidden) break;
      const isOutX = text.left < edge.left - SLACK_PX || text.right > edge.right + SLACK_PX;
      const isOutY = text.top < edge.top - SLACK_Y_PX || text.bottom > edge.bottom + SLACK_Y_PX;
      if (isOutX && textOverflow === 'ellipsis' && isWhole(box)) isHidden = true;
      else if ((isOutX && overflowX !== 'visible') || (isOutY && /hidden|clip/.test(overflowY)))
        tell(`cut off by “${box.className}”`);
      else if ((isOutX || isOutY) && !isPlaced && box.matches(CONTROL)) tell('out of its button');
      if (position === 'absolute') isPlaced = true;
      if (canScroll || isHidden) break;
    }
    if (isHidden || canScroll) continue;
    if (text.left < 0 || text.right > innerWidth || text.top < 0 || text.bottom > innerHeight) {
      tell('out of the window');
    }
  }
  return [...found];
}

/** Shows the page in a language and waits until it stands in it. */
async function speak(page: Page, locale: string): Promise<void> {
  await page.evaluate(
    // SAFETY: the preload puts the bridge on every page of the application.
    (to) => (window as unknown as { bridge: Bridge }).bridge.settings.set('ui.locale', to),
    locale,
  );
  await expect(page.locator('html')).toHaveAttribute('lang', locale);
  // Before the new words are laid out, the old ones would be looked at.
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      }),
  );
}

/** Expects every text on `page` to be whole in each language, or in the one it has, and leaves it in that one. */
export async function expectUnclipped(page: Page, isOneLanguage: boolean): Promise<void> {
  const first = (await page.locator('html').getAttribute('lang')) ?? 'en';
  const other = first === 'en' ? 'el' : 'en';
  for (const locale of isOneLanguage ? [first] : [first, other]) {
    await speak(page, locale);
    // Asked again until it holds: a window may still grow or be filled.
    await expect.soft
      .poll(() => page.evaluate(findClipped), {
        message: `texts cut off in “${locale}”`,
        timeout: 2000,
      })
      .toEqual([]);
  }
  await speak(page, first);
}
