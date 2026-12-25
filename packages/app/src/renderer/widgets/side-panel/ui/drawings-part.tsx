/**
 * The Drawings panel: everything that was drawn and kept on the map, in the groups of the project
 * (`docs/plans/left-panel.md` sections 3 and 4).
 *
 * @remarks
 * Owns: which rows and groups are listed, what is searched and folded, and the card of what is chosen.
 * Does not own: what a row says (`features/measure`, `features/terrain-tools`), what is done to it
 * (`../model/list-actions.ts`), what is renamed and ticked (`../model/list-state.ts`), the keys
 * (`use-panel-keys.ts`), what stands over the list (`list-tools.tsx`), the menu (`use-row-menu.ts`) or the
 * list itself (`shared/ui`).
 * Runs in: Electron renderer.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { Group, ProjectDocument } from '@/entities/map-project/index.ts';
import { isOnPack, type PackStore } from '@/entities/terrain-pack/index.ts';
import {
  bringDrawing,
  ChosenDrawing,
  measureSessionOf,
  SeveralLook,
  useDrawingRows,
} from '@/features/measure/index.ts';
import {
  createKeptArranging,
  DrawnFigures,
  terrainToolsOf,
  useKeptRows,
  type TerrainToolsProps,
} from '@/features/terrain-tools/index.ts';
import { foldText } from '@/shared/lib/index.ts';
import {
  ContextMenu,
  GroupHeader,
  GroupList,
  GroupRow,
  type ListGroup,
} from '@/shared/ui/index.ts';
import { createListActions, keyOf, rowOfKey, type ListActions } from '../model/list-actions.ts';
import { createListState, type ListStore } from '../model/list-state.ts';
import type { PanelStore } from '../model/panel-store.ts';
import { OneCard, SeveralCard } from './chosen-cards.tsx';
import { ListTools } from './list-tools.tsx';
import styles from './drawings-part.module.css';
import { useListKeys } from './use-panel-keys.ts';
import { useRowMenu, type MenuGroup } from './use-row-menu.ts';

interface DrawingsPartProps extends TerrainToolsProps {
  readonly isOpen: boolean;
  readonly packs: PackStore;
  readonly document: ProjectDocument;
  readonly panels: PanelStore;
  readonly folded: readonly string[];
}

interface DrawingsListProps extends Omit<DrawingsPartProps, 'isOpen' | 'document'> {
  readonly list: ListStore;
  readonly actions: ListActions;
}

/** The id of what is in no group, in the list and in the setting. */
const NONE = 'none';
/** With the name, since every project counts its groups from 1. */
const foldOf = (group: Group | null): string =>
  group === null ? `drawings.${NONE}` : `drawings.${String(group.id)}.${group.name.slice(0, 40)}`;

/** Its keys work while the panel is closed too; only the list needs it open. */
export function DrawingsPart({ isOpen, document, ...props }: DrawingsPartProps) {
  const { map, terrain, api, panels } = props;
  const [session] = useState(() => measureSessionOf(map, api.settings));
  const [tools] = useState(() => terrainToolsOf(map, terrain, api.settings));
  const [actions] = useState(() =>
    createListActions(document, session, tools, createKeptArranging(document)),
  );
  const [list] = useState(() => createListState(session));
  useEffect(
    () =>
      session.store.subscribe(({ isEditAsked }) => {
        if (!isEditAsked) return;
        session.store.setState({ isEditAsked: false });
        panels.show('drawings');
      }),
    [session, panels],
  );
  useListKeys({ panels, list, actions, session, tools });
  return isOpen && <DrawingsList {...props} list={list} actions={actions} />;
}

function DrawingsList(props: DrawingsListProps) {
  const { map, terrain, api, packs, panels, folded, list, actions } = props;
  const { t } = useTranslation('side-panel');
  const { pack } = useSyncExternalStore(packs.store.subscribe, packs.store.getState);
  const drawings = useDrawingRows({
    map,
    api,
    isOnMap: (at) => pack === null || isOnPack(pack.manifest, at),
  });
  const kept = useKeptRows({ map, terrain, api });
  const { session, chosenId, several } = drawings;
  const { subscribe, getState } = session.store;
  const groups = useSyncExternalStore(subscribe, () => getState().groups);
  const isOnly = useSyncExternalStore(subscribe, () => getState().onlyIds !== null);
  const nextGroupId = useSyncExternalStore(subscribe, () => getState().nextGroupId);
  const isAsked = useSyncExternalStore(subscribe, () => getState().askedField !== null);
  const isChoosing = useSyncExternalStore(subscribe, () => getState().isChoosingSeveral);

  const [find, setFind] = useState('');
  const { renaming, ticked, isFindAsked } = useSyncExternalStore(list.subscribe, list.getState);
  const setRenaming = (key: string | null): void => {
    list.setState({ renaming: key });
  };
  const setTicked = (keys: readonly string[]): void => {
    list.setState({ ticked: keys });
  };

  const isThere = (id: number | null): boolean => groups.some((group) => group.id === id);
  const items = [
    ...drawings.items.map((each) => ({ ...each, key: keyOf('drawing', each.id) })),
    ...kept.items.map((each) => ({ ...each, key: keyOf('kept', each.id) })),
  ];
  const itemOf = new Map(items.map((each) => [each.key, each]));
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
  const openKept = kept.items.find(({ isSelected }) => isSelected);
  const shownKey =
    chosenId !== null
      ? keyOf('drawing', chosenId)
      : openKept === undefined
        ? null
        : keyOf('kept', openKept.id);
  const shownGroup = items.find(({ key }) => key === shownKey)?.groupId ?? null;
  const shownFold = foldOf(groups.find(({ id }) => id === shownGroup) ?? null);
  useEffect(() => {
    if (shownKey !== null) panels.foldAll([shownFold], false);
  }, [shownKey, shownFold, panels]);

  const makeGroup = (keys: readonly string[]): void => {
    const id = actions.makeGroup(keys, (number) => t('list.groupName', { number }));
    if (id === null) return;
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
          if (isOff) actions.reveal([key]);
          else actions.hide([key], true);
        }}
        menuLabel={t('list.menu', { name })}
        onMenu={(at) => {
          menu.ofRow(
            {
              key,
              name,
              groupId,
              isLocked,
              isHeld,
              isDrawing,
              isChosen: isTicked,
              onBring: () => {
                if (isOff) actions.reveal([key]);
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
    const isFolded = sought === '' && folded.includes(foldOf(group));
    // A group that is no more shown alone, or was never hidden, hides all of it at once.
    const isOff =
      group?.isHidden ?? (all.length > 0 && all.every((key) => itemOf.get(key)?.isOff === true));
    const isNext = group !== null && nextGroupId === groupId && !group.isHidden && !group.isLocked;
    const ofMenu: MenuGroup = {
      group,
      name,
      keys: all,
      isNext,
      onChooseAll: () => {
        choose(all);
      },
    };
    const count = all.length;
    const words = count === 0 ? t('list.emptyGroup') : t('list.count', { count });
    const detail = isNext ? t('list.next', { count }) : words;
    return {
      id,
      label: name,
      rows: isFolded ? [] : seen,
      canMove: group !== null && sought === '',
      header: (
        <GroupHeader
          label={name}
          detail={detail}
          isNext={isNext}
          isFolded={isFolded}
          onToggle={() => {
            panels.toggleFold(foldOf(group));
          }}
          isOff={isOff}
          lockedLabel={group?.isLocked === true ? t('list.locked') : undefined}
          renaming={fieldFor(id, name, (typed) => {
            if (group !== null) actions.groups.rename(group.id, typed);
          })}
          eyeLabel={isOff ? t('list.show', { name }) : t('list.hide', { name })}
          onEye={() => {
            hide(() => {
              if (group === null && isOff) actions.reveal(all);
              else if (group === null) actions.hide(all, true);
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
  const folds = [...groups.map(foldOf), foldOf(null)];
  const isAllFolded = folds.every((each) => folded.includes(each));

  const one = isChoosing || several.length > 0 || chosenId === null ? null : chosenId;
  const oneRow = one === null ? null : drawings.rowOf(one);
  const itsGroup = groups.find(({ id }) => id === oneRow?.groupId);
  const lockedKeys = new Set(
    drawings.items.filter((each) => each.isLocked).map(({ id }) => keyOf('drawing', id)),
  );
  const chosenDrawings = chosen.filter((key) => rowOfKey(key).of === 'drawing');
  const isAllLocked =
    chosenDrawings.length > 0 && chosenDrawings.every((key) => lockedKeys.has(key));

  return (
    <>
      <ListTools
        find={find}
        onFind={setFind}
        isFindAsked={isFindAsked}
        onFindTaken={() => {
          list.setState({ isFindAsked: false });
        }}
        isAllFolded={isAllFolded}
        onFoldAll={() => {
          panels.foldAll(folds, !isAllFolded);
        }}
        onNewGroup={() => {
          makeGroup([]);
        }}
        isChoosing={isChoosing}
        onChoose={
          items.length === 0
            ? null
            : () => {
                if (isChoosing) {
                  stopChoosing();
                  return;
                }
                session.send({ type: 'choose', tool: 'select' });
                session.store.setState({ isChoosingSeveral: true });
              }
        }
        onShowRest={
          isOnly
            ? () => {
                actions.showOnly(null);
              }
            : null
        }
      />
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
          isAsked={isAsked}
          onLock={() => {
            session.arrange.lock([oneRow.id], !oneRow.isLocked);
          }}
        >
          <ChosenDrawing
            map={map}
            api={api}
            tells={(ground) => (
              <DrawnFigures map={map} terrain={terrain} api={api} drawing={ground} />
            )}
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
          isAsked={isAsked}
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
