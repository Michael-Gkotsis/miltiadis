import { useRef } from 'react';
import { Menu, MenuItem } from 'react-aria-components/Menu';
import { Popover } from 'react-aria-components/Popover';
import { Text } from 'react-aria-components/Text';
import styles from './context-menu.module.css';

export interface ContextMenuItem {
  readonly id: string;
  readonly label: string;
  /** A line under the label, such as why the item is disabled. */
  readonly description?: string;
  /** The key that does the same without the menu, such as `Esc`. */
  readonly shortcut?: string | undefined;
  readonly isDisabled?: boolean;
  readonly onAction: () => void;
}

export interface ContextMenuProps {
  /**
   * The point the menu opens at, in client (viewport) CSS pixels, or `null` while it is closed. A
   * `longPress` gesture of `shared/lib` is such a value; with `pointer: 'keyboard'` the first item
   * takes focus.
   */
  readonly at: { readonly x: number; readonly y: number; readonly pointer?: string } | null;
  /** The accessible name of the menu. */
  readonly label: string;
  readonly items: readonly ContextMenuItem[];
  /** Called after a choice, by `Esc` and by a press outside; the caller then sets `at` to `null`. */
  readonly onClose: () => void;
}

/**
 * The menu of a place rather than of a control: the caller says where and when, so that a surface
 * which reads its own gestures, such as the map, opens it for a right click, a long press and the
 * context-menu key alike.
 */
export function ContextMenu({ at, label, items, onClose }: ContextMenuProps) {
  // The position comes from `at`; React Aria still wants an element to watch for size and scroll.
  const page = useRef(document.body);
  if (at === null) return null;
  return (
    <Popover
      // A new point is a new menu: the position is worked out when it opens.
      key={`${String(at.x)} ${String(at.y)}`}
      isOpen
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
      triggerRef={page}
      getTargetRect={() => new DOMRect(at.x, at.y, 0, 0)}
      placement="bottom start"
      offset={0}
      aria-label={label}
      className={styles['popover'] ?? ''}
    >
      <Menu
        aria-label={label}
        autoFocus={at.pointer === 'keyboard' ? 'first' : true}
        onClose={onClose}
        className={styles['menu'] ?? ''}
      >
        {items.map((item) => (
          <MenuItem
            key={item.id}
            id={item.id}
            textValue={item.label}
            isDisabled={item.isDisabled ?? false}
            onAction={item.onAction}
            className={styles['item'] ?? ''}
          >
            {/* All that is seen is part of the name (WCAG 2.2, 2.5.3). */}
            <Text slot="label" className={styles['name'] ?? ''}>
              <span className={styles['label']}>
                {item.label}
                {item.shortcut !== undefined && (
                  <>
                    {' '}
                    <kbd className={styles['shortcut']}>{item.shortcut}</kbd>
                  </>
                )}
              </span>
              {item.description !== undefined && (
                // The space keeps the two lines apart where they are read as one name.
                <span className={styles['description']}>{` ${item.description}`}</span>
              )}
            </Text>
          </MenuItem>
        ))}
      </Menu>
    </Popover>
  );
}
