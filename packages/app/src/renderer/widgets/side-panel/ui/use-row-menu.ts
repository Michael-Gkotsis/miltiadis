/**
 * The one menu of the Drawings panel: of a row, of a group, and of the groups to move to.
 *
 * @remarks
 * Owns: which items each has and in what order, and that "Move to a group" opens the groups in its place.
 * Does not own: what the items do (`../model/list-actions.ts`) or the look (`shared/ui`).
 * Runs in: Electron renderer.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Group } from '@/entities/map-project/index.ts';
import { useKeyOf, type Shortcut } from '@/shared/lib/index.ts';
import type { ContextMenuItem, MenuPlace } from '@/shared/ui/index.ts';
import type { ListActions } from '../model/list-actions.ts';

interface OpenMenu {
  readonly at: MenuPlace;
  readonly label: string;
  readonly items: readonly ContextMenuItem[];
}

export interface MenuRow {
  readonly key: string;
  readonly name: string;
  readonly groupId: number | null;
  /** By its own lock, and by that of its group. */
  readonly isLocked: boolean;
  readonly isHeld: boolean;
  /** Can be copied and locked by itself: a kept line cannot. */
  readonly isDrawing: boolean;
  /** Chosen, so that the keys act on it and stand in the menu. */
  readonly isChosen: boolean;
  readonly onBring: () => void;
  readonly onDuplicate: () => void;
  /** Shows what several views see together; only for a view. */
  readonly onSeveral: (() => void) | null;
}

export interface MenuGroup {
  /** `null` for what is in no group. */
  readonly group: Group | null;
  readonly name: string;
  readonly keys: readonly string[];
  readonly isNext: boolean;
  /** Its fold and the like are of no concern here; these choose all that is in it. */
  readonly onChooseAll: () => void;
}

interface RowMenuProps {
  readonly actions: ListActions;
  readonly groups: readonly Group[];
  /** Opens the field for a name in the row or the header with this key. */
  readonly onRename: (key: string) => void;
  /** Makes a group of `keys` and asks for its name. */
  readonly onMakeGroup: (keys: readonly string[]) => void;
}

const item = (
  id: string,
  label: string,
  onAction: () => void,
  isDisabled = false,
  shortcut?: string,
): ContextMenuItem => ({
  ...{ id, label, onAction, isDisabled },
  ...(shortcut === undefined ? {} : { shortcut }),
});

export interface RowMenu {
  readonly open: OpenMenu | null;
  readonly close: () => void;
  readonly ofRow: (row: MenuRow, at: MenuPlace) => void;
  readonly ofGroup: (group: MenuGroup, at: MenuPlace) => void;
  /** The groups that `keys` can go into; `label` says what is moved. */
  readonly ofMove: (keys: readonly string[], label: string, at: MenuPlace) => void;
}

export function useRowMenu({ actions, groups, onRename, onMakeGroup }: RowMenuProps): RowMenu {
  const { t } = useTranslation('side-panel');
  const keyOf = useKeyOf();
  const [open, setOpen] = useState<OpenMenu | null>(null);
  const ofMove: RowMenu['ofMove'] = (keys, label, at) => {
    const items = groups.map(({ id, name, isLocked }) =>
      item(
        String(id),
        name,
        () => {
          actions.group(keys, id);
        },
        isLocked,
      ),
    );
    items.push(
      item('none', t('list.none'), () => {
        actions.group(keys, null);
      }),
      item('new', t('menu.newGroup'), () => {
        onMakeGroup(keys);
      }),
    );
    // Another place is another menu, which then does not close with the one that asked for it.
    setOpen({ at: { ...at, y: at.y + 1 }, label: t('menu.moveTo', { name: label }), items });
  };
  return {
    open,
    // A choice that opened the next menu closes only its own.
    close: () => {
      setOpen((now) => (now === open ? null : now));
    },
    ofMove,
    ofRow(row, at) {
      const { key, name, isLocked, isHeld, isDrawing, isChosen, onSeveral } = row;
      const keyFor = (shortcut: Shortcut) => (isChosen ? keyOf(shortcut) : undefined);
      const items = [
        item('bring', t('menu.bring'), row.onBring),
        item(
          'rename',
          t('menu.rename'),
          () => {
            onRename(key);
          },
          isHeld,
        ),
        item(
          'only',
          t('menu.only'),
          () => {
            actions.showOnly([key]);
          },
          false,
          keyFor('showOnly'),
        ),
        item(
          'move',
          t('menu.move'),
          () => {
            ofMove([key], name, at);
          },
          isHeld,
        ),
        ...(onSeveral === null ? [] : [item('several', t('menu.several'), onSeveral)]),
        ...(isDrawing
          ? [
              item('duplicate', t('menu.duplicate'), row.onDuplicate, false, keyFor('duplicate')),
              item(
                'lock',
                isLocked ? t('menu.unlock') : t('menu.lock'),
                () => {
                  actions.lock([key], !isLocked);
                },
                // The lock of its group holds it too.
                isHeld && !isLocked,
                keyFor('lock'),
              ),
            ]
          : []),
        item(
          'remove',
          t('menu.remove'),
          () => {
            actions.remove([key]);
          },
          isHeld,
          isDrawing ? keyFor('remove') : undefined,
        ),
      ];
      setOpen({ at, label: t('list.menu', { name }), items });
    },
    ofGroup({ group, name, keys, isNext, onChooseAll }, at) {
      const isEmpty = keys.length === 0;
      const ofAll = [
        item('all', t('menu.chooseAll'), onChooseAll, isEmpty),
        item(
          'only',
          t('menu.onlyGroup'),
          () => {
            actions.showOnly(keys);
          },
          isEmpty,
        ),
      ];
      const label = t('list.menu', { name });
      if (group === null) {
        const make = item('make', t('menu.makeGroup'), () => {
          onMakeGroup(keys);
        });
        setOpen({ at, label, items: [...ofAll, make] });
        return;
      }
      const { id, isLocked, isHidden } = group;
      const place = groups.findIndex((each) => each.id === id);
      const items = [
        item('rename', t('menu.rename'), () => {
          onRename(String(id));
        }),
        item(
          'next',
          isNext ? t('menu.notNext') : t('menu.next'),
          () => {
            actions.setNextGroup(isNext ? null : id);
          },
          isLocked || isHidden,
        ),
        ...ofAll,
        item(
          'up',
          t('menu.up'),
          () => {
            actions.groups.move(id, groups[place - 1]?.id ?? null);
          },
          place === 0,
        ),
        item(
          'down',
          t('menu.down'),
          () => {
            actions.groups.move(id, groups[place + 2]?.id ?? null);
          },
          place === groups.length - 1,
        ),
        item('lock', isLocked ? t('menu.unlock') : t('menu.lock'), () => {
          actions.groups.setLocked(id, !isLocked);
        }),
        item(
          'apart',
          t('menu.apart'),
          () => {
            actions.groups.remove(id);
          },
          isLocked,
        ),
        item(
          'remove',
          t('menu.removeGroup'),
          () => {
            actions.removeGroup(id, keys);
          },
          isLocked,
        ),
      ];
      setOpen({ at, label, items });
    },
  };
}
