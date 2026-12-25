/**
 * The Drawings panel: everything that was drawn and kept on the map, in the groups of the project
 * (`docs/plans/left-panel.md` sections 3 and 4).
 *
 * @remarks
 * Owns: which rows and groups are listed, what is searched, folded, renamed and ticked, and the card of
 * what is chosen.
 * Does not own: what a row says (`features/measure`, `features/terrain-tools`), what is done to it
 * (`../model/list-actions.ts`), the menu (`use-row-menu.ts`) or the list itself (`shared/ui`).
 * Runs in: Electron renderer.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { Group, ProjectDocument } from '@/entities/map-project/index.ts';
import { isOnPack, type PackStore } from '@/entities/terrain-pack/index.ts';
import {
  bringDrawing,
  ChosenDrawing,
  SeveralLook,
  useDrawingRows,
} from '@/features/measure/index.ts';
import {
  createKeptArranging,
  DrawnFigures,
  useKeptRows,
  type TerrainToolsProps,
} from '@/features/terrain-tools/index.ts';
import { foldText } from '@/shared/lib/index.ts';
import {
  Button,
  ContextMenu,
  FOLDER_GLYPH,
  GroupHeader,
  GroupList,
  GroupRow,
  IconButton,
  TextField,
  TICK_GLYPH,
  type ListGroup,
} from '@/shared/ui/index.ts';
import { createListActions, keyOf, rowOfKey } from '../model/list-actions.ts';
import type { PanelStore } from '../model/panel-store.ts';
import { OneCard, SeveralCard } from './chosen-cards.tsx';
import styles from './drawings-part.module.css';
import { useRowMenu, type MenuGroup } from './use-row-menu.ts';

interface DrawingsPartProps extends TerrainToolsProps {
  readonly packs: PackStore;
  readonly document: ProjectDocument;
  readonly panels: PanelStore;
  readonly folded: readonly string[];
}

/** The id of what is in no group, in the list and in the setting. */
const NONE = 'none';
const foldOf = (groupId: number | null): string => `drawings.${String(groupId ?? NONE)}`;

const FOLD = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M7 4l5 5 5-5M7 20l5-5 5 5" />
  </svg>
);
const UNFOLD = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M7 9l5-5 5 5M7 15l5 5 5-5" />
  </svg>
);

export function DrawingsPart(props: DrawingsPartProps) {
  const { map, terrain, api, packs, document, panels, folded } = props;
  const { t } = useTranslation('side-panel');
  const { pack } = useSyncExternalStore(packs.store.subscribe, packs.store.getState);
  const drawings = useDrawingRows({
    ...{ map, api },
    isOnMap: (at) => pack === null || isOnPack(pack.manifest, at),
  });
  const kept = useKeptRows({ map, terrain, api });
  const { session, chosenId, several } = drawings;
  const [actions] = useState(() =>
    createListActions(document, session, kept.tools, createKeptArranging(document)),
  );
  const { subscribe, getState } = session.store;
  const groups = useSyncExternalStore(subscribe, () => getState().groups);
  const isOnly = useSyncExternalStore(subscribe, () => getState().onlyIds !== null);
  const nextGroupId = useSyncExternalStore(subscribe, () => getState().nextGroupId);
  const isChoosing = useSyncExternalStore(subscribe, () => getState().isChoosingSeveral);

  const [find, setFind] = useState('');
  /** The key of the row, or the id of the group, whose name is being typed. */
  const [renaming, setRenaming] = useState<string | null>(null);
  /** Kept lines and views that are ticked; the drawings that are, the session knows. */
  const [ticked, setTicked] = useState<readonly string[]>([]);

  const isThere = (id: number | null): boolean => groups.some((group) => group.id === id);
  const items = [
    ...drawings.items.map((each) => ({ ...each, key: keyOf('drawing', each.id) })),
    ...kept.items.map((each) => ({ ...each, key: keyOf('kept', each.id) })),
  ];
  const sought = foldText(find.trim());
  const keysOf = (groupId: number | null): readonly string[] =>
    items
      .filter((each) => (isThere(each.groupId) ? each.groupId : null) === groupId)
      .map(({ key }) => key);
  const found = new Set(
    items.filter(({ name }) => foldText(name).includes(sought)).map(({ key }) => key),
  );
  const chosen = [
    ...(several.length > 0 ? several : chosenId === null ? [] : [chosenId]).map((id) =>
      keyOf('drawing', id),
    ),
    ...(isChoosing ? ticked.filter((key) => items.some((each) => each.key === key)) : []),
  ];

  // What is chosen on the map comes into view here, also out of a folded group.
  const openKept = kept.items.find(({ id }) => kept.rowOf(id)?.isSelected === true);
  const shownKey =
    chosenId !== null
      ? keyOf('drawing', chosenId)
      : openKept === undefined
        ? null
        : keyOf('kept', openKept.id);
  const shownGroup = items.find(({ key }) => key === shownKey)?.groupId ?? null;
  const shownFold = foldOf(isThere(shownGroup) ? shownGroup : null);
  useEffect(() => {
    if (shownKey !== null) panels.foldAll([shownFold], false);
  }, [shownKey, shownFold, panels]);

  const makeGroup = (keys: readonly string[]): void => {
    const number = String((groups.at(-1)?.id ?? 0) + 1);
    const id = actions.makeGroup(keys, t('list.groupName', { number }));
    if (keys.length === 0) actions.setNextGroup(id);
    setFind('');
    setRenaming(String(id));
  };
  const menu = useRowMenu({ actions, groups, onRename: setRenaming, onMakeGroup: makeGroup });
  const choose = (keys: readonly string[]): void => {
    session.store.setState({ isChoosingSeveral: true });
    const rows = keys.map(rowOfKey);
    session.pickAll(rows.filter(({ of }) => of === 'drawing').map(({ id }) => id));
    setTicked(keys.filter((key) => rowOfKey(key).of === 'kept'));
  };
  const stopChoosing = (): void => {
    session.store.setState({ isChoosingSeveral: false });
    session.dismiss();
    setTicked([]);
  };
  /** An eye acts on what is hidden by itself, so what was shown alone comes first. */
  const hide = (act: () => void): void => {
    if (isOnly) actions.showOnly(null);
    act();
  };

  const fieldFor = (key: string, name: string, onTyped: (typed: string) => void) =>
    renaming === key
      ? {
          label: t('list.nameField', { name }),
          value: name,
          onDone: (typed: string | null) => {
            setRenaming(null);
            if (typed !== null && typed.trim() !== '' && typed !== name) onTyped(typed);
          },
        }
      : undefined;

  const row = (key: string) => {
    const { of, id } = rowOfKey(key);
    const isDrawing = of === 'drawing';
    const drawing = isDrawing ? drawings.rowOf(id) : null;
    const its = drawing ?? (isDrawing ? null : kept.rowOf(id));
    if (its === null) return null;
    const { name, groupId, isOff } = its;
    const isLocked = drawing?.isLocked === true;
    const isTicked = chosen.includes(key);
    const isHeld = isLocked || groups.some((each) => each.id === groupId && each.isLocked);
    const press = (): void => {
      if (isChoosing && isDrawing) session.pickAlso(id);
      else if (isChoosing)
        setTicked(isTicked ? ticked.filter((each) => each !== key) : [...ticked, key]);
      else if (isDrawing && chosenId === id) session.dismiss();
      else if (isDrawing) {
        session.pick({ id });
        bringDrawing(map, session, id);
      } else if (its.isSelected) kept.close(id);
      else {
        kept.tools.open(id);
        kept.bring(id);
      }
    };
    return (
      <GroupRow
        label={name}
        detail={its.detail}
        picture={its.picture}
        isSelected={isChoosing ? isTicked : its.isSelected}
        isTicked={isChoosing ? isTicked : null}
        isOff={isOff}
        lockedLabel={isLocked ? t('list.locked') : undefined}
        renaming={fieldFor(key, name, (typed) => {
          actions.rename(key, typed);
        })}
        onPress={press}
        onHint={drawing?.onHint}
        eyeLabel={isOff ? t('list.show', { name }) : t('list.hide', { name })}
        onEye={() => {
          hide(() => {
            actions.hide([key], !isOff);
          });
        }}
        menuLabel={t('list.menu', { name })}
        onMenu={(at) => {
          menu.ofRow(
            {
              ...{ key, name, groupId, isLocked, isHeld, isDrawing },
              onBring: () => {
                if (isOff) actions.hide([key], false);
                if (isDrawing) {
                  session.pick({ id });
                  bringDrawing(map, session, id, true);
                } else {
                  kept.tools.open(id);
                  kept.bring(id, true);
                }
              },
              onDuplicate: () => {
                session.arrange.duplicate([id]);
              },
              onSeveral: isDrawing ? null : kept.onSeveral(id),
            },
            at,
          );
        }}
      />
    );
  };

  const listed = (group: Group | null): ListGroup | null => {
    const groupId = group?.id ?? null;
    const all = keysOf(groupId);
    const seen = all.filter((key) => found.has(key));
    if (sought !== '' && seen.length === 0) return null;
    const id = String(groupId ?? NONE);
    const name = group?.name ?? t('list.none');
    const isFolded = sought === '' && folded.includes(foldOf(groupId));
    // A group that is no more shown alone, or was never hidden, hides all of it at once.
    const isOff =
      group?.isHidden ??
      (all.length > 0 &&
        all.every((key) => {
          const { of, id: its } = rowOfKey(key);
          return (of === 'drawing' ? drawings.rowOf(its) : kept.rowOf(its))?.isOff === true;
        }));
    const isNext = group !== null && nextGroupId === groupId && !group.isHidden && !group.isLocked;
    const ofMenu: MenuGroup = {
      ...{ group, name, keys: all, isNext },
      onChooseAll: () => {
        choose(all);
      },
    };
    const count = all.length;
    return {
      id,
      label: name,
      rows: isFolded ? [] : seen,
      canMove: group !== null && sought === '',
      header: (
        <GroupHeader
          label={name}
          detail={isNext ? t('list.next', { count }) : t('list.count', { count })}
          isNext={isNext}
          isFolded={isFolded}
          onToggle={() => {
            panels.toggleFold(foldOf(groupId));
          }}
          isOff={isOff}
          lockedLabel={group?.isLocked === true ? t('list.locked') : undefined}
          renaming={fieldFor(id, name, (typed) => {
            if (group !== null) actions.groups.rename(group.id, typed);
          })}
          eyeLabel={isOff ? t('list.show', { name }) : t('list.hide', { name })}
          onEye={() => {
            hide(() => {
              if (group === null) actions.hide(all, !isOff);
              else session.setGroupHidden(group.id, !isOff);
            });
          }}
          menuLabel={t('list.menu', { name })}
          onMenu={(at) => {
            menu.ofGroup(ofMenu, at);
          }}
        />
      ),
    };
  };
  const hasLoose = keysOf(null).length > 0;
  const lists = [...groups, ...(hasLoose ? [null] : [])]
    .map(listed)
    .filter((each) => each !== null);
  const folds = [...groups.map(({ id }) => foldOf(id)), foldOf(null)];
  const isAllFolded = folds.every((each) => folded.includes(each));

  const one = isChoosing || several.length > 0 || chosenId === null ? null : chosenId;
  const oneRow = one === null ? null : drawings.rowOf(one);
  const itsGroup = groups.find(({ id }) => id === oneRow?.groupId);
  const chosenDrawings = chosen.map(rowOfKey).filter(({ of }) => of === 'drawing');
  const isAllLocked =
    chosenDrawings.length > 0 &&
    chosenDrawings.every(({ id }) => drawings.rowOf(id)?.isLocked === true);

  return (
    <>
      <div className={styles['tools']}>
        <div className={styles['line']}>
          <div className={styles['find']}>
            <TextField
              isLabelHidden
              label={t('list.find')}
              placeholder={t('list.find')}
              value={find}
              onChange={setFind}
            />
          </div>
          <IconButton
            label={isAllFolded ? t('list.openAll') : t('list.foldAll')}
            words=""
            icon={isAllFolded ? UNFOLD : FOLD}
            onPress={() => {
              panels.foldAll(folds, !isAllFolded);
            }}
          />
        </div>
        <div className={styles['pair']}>
          <Button
            icon={FOLDER_GLYPH}
            onPress={() => {
              makeGroup([]);
            }}
          >
            {t('list.newGroup')}
          </Button>
          <Button
            icon={TICK_GLYPH}
            isPressed={isChoosing}
            isDisabled={items.length === 0}
            onPress={() => {
              if (isChoosing) {
                stopChoosing();
                return;
              }
              session.send({ type: 'choose', tool: 'select' });
              session.store.setState({ isChoosingSeveral: true });
            }}
          >
            {t('list.choose')}
          </Button>
        </div>
        {isOnly && (
          <div className={styles['only']} role="status">
            <p>{t('list.only')}</p>
            <Button
              onPress={() => {
                actions.showOnly(null);
              }}
            >
              {t('list.showAll')}
            </Button>
          </div>
        )}
      </div>
      {items.length === 0 && groups.length === 0 && (
        <p className={styles['note']}>{t('list.empty')}</p>
      )}
      {sought !== '' && lists.length === 0 && (
        <p className={styles['note']}>{t('list.findNone')}</p>
      )}
      <GroupList
        label={t('list.label')}
        groups={lists}
        row={row}
        shownKey={shownKey}
        onMoveRow={(key, groupId, beforeKey) => {
          const id = groupId === NONE ? null : Number(groupId);
          if (groups.some((each) => each.id === id && each.isLocked)) return;
          actions.place(chosen.includes(key) ? chosen : [key], id, beforeKey);
        }}
        onMoveGroup={(id, beforeId) => {
          actions.groups.move(Number(id), beforeId === null ? null : Number(beforeId));
        }}
      />
      {oneRow !== null && (
        <OneCard
          name={oneRow.name}
          detail={
            itsGroup === undefined ? t('list.none') : t('chosen.in', { group: itsGroup.name })
          }
          picture={oneRow.picture}
          isLocked={oneRow.isLocked}
          isLockedByGroup={itsGroup?.isLocked === true}
          onLock={() => {
            session.arrange.lock([oneRow.id], !oneRow.isLocked);
          }}
        >
          <ChosenDrawing
            map={map}
            api={api}
            tells={(ground) => <DrawnFigures {...{ map, terrain, api }} drawing={ground} />}
          />
        </OneCard>
      )}
      {(isChoosing || several.length > 0) && (
        <SeveralCard
          count={chosen.length}
          hasDrawings={chosenDrawings.length > 0}
          isLocked={isAllLocked}
          onMakeGroup={() => {
            makeGroup(chosen);
            stopChoosing();
          }}
          onMove={(at) => {
            menu.ofMove(chosen, t('chosen.count', { count: chosen.length }), at);
          }}
          onHide={() => {
            actions.hide(chosen, true);
          }}
          onLock={() => {
            actions.lock(chosen, !isAllLocked);
          }}
          onRemove={() => {
            actions.remove(chosen);
          }}
          onDone={stopChoosing}
          look={<SeveralLook map={map} api={api} />}
        />
      )}
      <ContextMenu
        at={menu.open?.at ?? null}
        label={menu.open?.label ?? ''}
        items={menu.open?.items ?? []}
        onClose={menu.close}
      />
    </>
  );
}
