/**
 * Spike S-06, the page: what a finger presses (M0 plan 10.4, risk of STD-TEST-10).
 *
 * @remarks
 * Owns: a React Aria `Button` with its count of presses, an element with
 * `MenuTrigger trigger="contextMenu"`, a paragraph to hold a finger on, and the record of what the
 * page saw: clicks, and context menus that nothing prevented.
 * Does not own: the touches, the map half of the spike or the verdict
 * (`packages/app/e2e/specs/spikes/s06.spike.ts`).
 * Runs in: Electron renderer (sandboxed), under the application's styles and input rules.
 */
import '../app/styles/index.css';
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Menu, MenuItem, MenuTrigger } from 'react-aria-components/Menu';
import { Popover } from 'react-aria-components/Popover';
import { refuseContextMenu } from '../app/input-rules.ts';
import { Button } from '../shared/ui/index.ts';
import styles from './s06.module.css';

/** What the page saw, as attributes of `<body>` for the driver to read. */
function count(name: 'clicks' | 'contextMenus' | 'unpreventedContextMenus'): void {
  document.body.dataset[name] = String(Number(document.body.dataset[name] ?? '0') + 1);
}

refuseContextMenu(document);
// On the window, so after every handler of the document and of React.
window.addEventListener('contextmenu', (event) => {
  count('contextMenus');
  if (!event.defaultPrevented) count('unpreventedContextMenus');
});
// In the capture phase: React Aria stops a click it has handled.
window.addEventListener(
  'click',
  () => {
    count('clicks');
  },
  true,
);

function Page() {
  const [presses, setPresses] = useState(0);
  return (
    <main className={styles['page']}>
      <Button
        onPress={() => {
          setPresses((before) => before + 1);
        }}
      >
        Count a press
      </Button>
      <p data-testid="presses">{presses}</p>
      <MenuTrigger trigger="contextMenu">
        <Button>Hold for the menu</Button>
        <Popover>
          <Menu className={styles['menu'] ?? ''} aria-label="Spike menu">
            <MenuItem className={styles['item'] ?? ''}>First entry</MenuItem>
            <MenuItem className={styles['item'] ?? ''}>Second entry</MenuItem>
          </Menu>
        </Popover>
      </MenuTrigger>
      <p data-testid="text">Text that a long press must not select.</p>
    </main>
  );
}

const root = document.getElementById('root');
if (root === null) throw new Error('no #root');
createRoot(root).render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
