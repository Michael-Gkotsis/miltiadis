/**
 * Spike S-11: MapLibre, React, React Aria and Zod under the strict policy (M0 plan 10.4, risks R-07
 * and R-16).
 *
 * @remarks
 * Owns: the S-11 criterion: the empty map renders; Zod parses in `jitless` mode; our `Dialog` and
 * `Popover` open, trap and restore focus and close by `Esc`, and our `ContextMenu` opens at a point,
 * takes focus and gives it back on `Esc`, in the React Compiler build; `usePress` adds no `<style>` element and its rule comes from our
 * stylesheet; no policy violation in the whole run. It also shows every base component and measures
 * each interactive element against 44 by 44 (the component test of M0 plan 8: the journeys measure
 * only what the application's own pages show).
 * Does not own: the fallbacks (a CSP hash source, or a pnpm patch), which are the owner's to take.
 * Runs in: Electron renderer (sandboxed).
 */
// First: it collects violations. Then, as in the application, Zod before any schema.
import { takeViolations } from './s11-violations.ts';
import '../app/zod-jitless.ts';
import '../app/styles/index.css';
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import * as z from 'zod/mini';
import {
  Button,
  Callout,
  COLORS,
  ContextMenu,
  Dialog,
  IconButton,
  List,
  ListRow,
  Popover,
  ProgressBar,
  Switch,
  Toolbar,
  VisuallyHidden,
} from '../shared/ui/index.ts';
import { measureTargets } from '../shared/lib/index.ts';
import {
  button,
  checkCloseButton,
  checkMenu,
  checkOutsidePress,
  checkTrapAndEscape,
  sleep,
  until,
  whileOpen,
  type OverlayCase,
} from './s11-drive.ts';
import { publishError, publishResult } from './spike-result.ts';
import styles from './s11.module.css';

const DIALOG: OverlayCase = { trigger: 'Open dialog', title: 'Spike dialog' };
const POPOVER: OverlayCase = { trigger: 'Open popover', title: 'Spike popover' };

const MENU = { trigger: 'Open menu', title: 'Spike menu' };

const GLYPH = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 3v12M7 8l5-5 5 5M4 15v5h16v-5" />
  </svg>
);

const nothing = (): void => {
  // The callout's button is here to be measured.
};

function Gallery() {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [menuAt, setMenuAt] = useState<{ x: number; y: number; pointer: string } | null>(null);
  return (
    <main className={styles['page']}>
      <div className={styles['column']}>
        <div className={styles['row']}>
          <Button
            onPress={() => {
              setIsDialogOpen(true);
            }}
          >
            {DIALOG.trigger}
          </Button>
          <Popover trigger={<Button>{POPOVER.trigger}</Button>} label={POPOVER.title}>
            <Button>First</Button>
            <Button>Second</Button>
          </Popover>
          <Button
            onPress={() => {
              setMenuAt({ x: 200, y: 200, pointer: 'keyboard' });
            }}
          >
            {MENU.trigger}
          </Button>
          <ContextMenu
            at={menuAt}
            label={MENU.title}
            items={[
              { id: 'first', label: 'First item', onAction: nothing },
              { id: 'second', label: 'Second item', onAction: nothing },
              { id: 'third', label: 'Disabled item', isDisabled: true, onAction: nothing },
            ]}
            onClose={() => {
              setMenuAt(null);
            }}
          />
        </div>
        <div className={styles['row']}>
          <Button variant="primary" icon={GLYPH}>
            Primary
          </Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Danger</Button>
          <Button isDisabled>Disabled</Button>
        </div>
        <div className={styles['row']}>
          <IconButton label="Export" icon={GLYPH} />
          <IconButton label="Export disabled" icon={GLYPH} isDisabled />
          <Toolbar label="Tools">
            <IconButton label="Chosen tool" icon={GLYPH} isSelected />
            <IconButton label="Other tool" icon={GLYPH} isSelected={false} />
          </Toolbar>
          <Toolbar label="Controls" orientation="vertical">
            <IconButton label="Zoom" icon={GLYPH} />
          </Toolbar>
        </div>
        <List label="List">
          <ListRow label="Row" detail="With a detail">
            <IconButton label="Remove row" icon={GLYPH} />
          </ListRow>
          <ListRow label="Row without a control" />
        </List>
        <Callout tone="warning" title="Callout" actions={[{ label: 'Dismiss', onPress: nothing }]}>
          A callout with one action.
        </Callout>
        <Switch label="Switch off" description="With a description" />
        <Switch label="Switch on" defaultSelected />
        <Switch label="Switch disabled" isDisabled />
        <ProgressBar label="Progress at 0" value={0} />
        <ProgressBar label="Progress at 40" value={40} valueText="About 3:00 left" />
        <ProgressBar label="Progress at 100" value={100} />
        <VisuallyHidden>Read and not shown</VisuallyHidden>
        <Dialog
          isOpen={isDialogOpen}
          onOpenChange={setIsDialogOpen}
          title={DIALOG.title}
          closeLabel="Close dialog"
          footer={
            <>
              <Button slot="close">Cancel</Button>
              <Button variant="primary">Confirm</Button>
            </>
          }
        >
          <p>The diagnostics dialog will sit here.</p>
          <Switch label="Switch in the dialog" />
          <ProgressBar label="Progress in the dialog" value={71} valueText="About 2:20 left" />
        </Dialog>
      </div>
      <div id="map" className={styles['map']} />
    </main>
  );
}

/** Renders the empty map as the application does; false when no first frame comes. */
async function drawsEmptyMap(): Promise<boolean> {
  const { createMapAdapter, mapWorkerUrl } = await import('../shared/map-adapter/index.ts');
  const map = createMapAdapter({
    workerUrl: mapWorkerUrl(),
    look: { palette: COLORS.dark, textPx: { large: 13, medium: 12, small: 11, line: 10 } },
  });
  const container = document.getElementById('map');
  if (container === null) return false;
  let hasDrawn = false;
  map.onFirstFrame(() => {
    hasDrawn = true;
  });
  map.mount(container);
  return until(() => hasDrawn, 60_000);
}

function parsesJitless(): boolean {
  const schema = z.object({ count: z.number().check(z.int()) });
  return z.config().jitless === true && schema.parse({ count: 2 }).count === 2;
}

try {
  const root = document.getElementById('root');
  if (root === null) throw new Error('no #root');
  createRoot(root).render(
    <StrictMode>
      <Gallery />
    </StrictMode>,
  );
  if (!(await until(() => document.getElementById('map') !== null)))
    throw new Error('not rendered');

  const emptyMapFirstFrame = await drawsEmptyMap();
  const zodParsesJitless = parsesJitless();

  const targets = new Map<Element, string | null>();
  measureTargets(targets);
  // Close, the switch, Cancel and Confirm.
  const dialogKeys = await checkTrapAndEscape(DIALOG, 4);
  const popoverKeys = await checkTrapAndEscape(POPOVER, 2);
  const dialogCloseButton = await checkCloseButton(DIALOG, 'Close dialog');
  const dialogCloseSlot = await checkCloseButton(DIALOG, 'Cancel');
  const dialogOutsidePress = await checkOutsidePress(DIALOG);
  await whileOpen(DIALOG, () => {
    measureTargets(targets);
  });
  await whileOpen(POPOVER, () => {
    measureTargets(targets);
  });
  const menu = await checkMenu(MENU, () => {
    measureTargets(targets);
  });
  const underTarget = [...targets.values()].filter((small) => small !== null);

  // `usePress` adds its element in an effect of the first pressable component.
  const libraryStyleElements = document.querySelectorAll('style').length;
  const pressableTouchAction = getComputedStyle(button(DIALOG.trigger)).touchAction;
  await sleep(500); // reports of violations are delivered later
  const violations = takeViolations();

  const checks = {
    emptyMapFirstFrame,
    zodParsesJitless,
    dialogTrapsFocus: dialogKeys.traps,
    dialogEscapeClosesAndRestores: dialogKeys.escapeClosesAndRestores,
    dialogCloseButton,
    dialogCloseSlot,
    dialogOutsidePress,
    popoverTrapsFocus: popoverKeys.traps,
    popoverEscapeClosesAndRestores: popoverKeys.escapeClosesAndRestores,
    menuTakesFocus: menu.takesFocus,
    menuEscapeClosesAndRestores: menu.escapeClosesAndRestores,
    noLibraryStyleElement: libraryStyleElements === 0,
    pressableRuleApplies: pressableTouchAction !== 'auto',
    allTargetsAtLeastMinimum: underTarget.length === 0,
    noPolicyViolation: violations.length === 0,
  };
  const failed = Object.entries(checks)
    .filter(([, holds]) => !holds)
    .map(([name]) => name);
  publishResult({
    outcome: failed.length === 0 ? 'pass' : 'fail',
    measured: {
      ...checks,
      pressableTouchAction,
      libraryStyleElements,
      targetsMeasured: targets.size,
      targetsUnderMinimum: underTarget.join('; ') || 'none',
      violations: violations.join('; ') || 'none',
    },
    note:
      failed.length === 0
        ? 'usePress adds no <style>, as the page holds its id (without it the element is created and refused); base.css carries its rule. No CSP change, no patch: neither fallback taken'
        : `failed: ${failed.join(', ')}`,
  });
} catch (error) {
  publishError(error);
}
