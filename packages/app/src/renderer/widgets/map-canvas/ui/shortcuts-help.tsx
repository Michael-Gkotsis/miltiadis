import { Fragment, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useStore } from 'zustand';
import type { Api } from '@/shared/api/index.ts';
import { followKeysOnButtons, keymapSettingsOf } from '@/shared/config/index.ts';
import {
  isChangeable,
  shortcutOf,
  textOfPress,
  useKeymap,
  useKeyOf,
  WINDOW_SHORTCUTS,
  type Shortcut,
  type WindowShortcut,
} from '@/shared/lib/index.ts';
import { Button, Dialog, IconButton, Switch, Toolbar } from '@/shared/ui/index.ts';
import { OwnKey } from './own-key.tsx';
import styles from './shortcuts-help.module.css';

interface Row {
  readonly label: string;
  /** Each way to do it, any of which is enough. */
  readonly ways: readonly string[];
  /** The shortcut whose key can be changed here. */
  readonly shortcut?: Shortcut;
}

interface Group {
  readonly title: string;
  readonly rows: readonly Row[];
}

const HELP = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M9 9a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1.2-1.5 2.4M12 17.5v.5" />
    <circle cx="12" cy="12" r="9" />
  </svg>
);

type GroupId = 'tools' | 'drawing' | 'editing' | 'map' | 'application';

const isOfWindow = (name: string): name is WindowShortcut => name in WINDOW_SHORTCUTS;

/** Everything that a key, the mouse or a finger does on the map, in the order it is learnt. */
function useGroups(): {
  readonly groups: readonly Group[];
  readonly names: Readonly<Record<Shortcut, string>>;
} {
  const { presses } = useKeymap();
  const { t } = useTranslation('map-canvas');
  const row = (group: GroupId, label: string, ...ways: string[]) => ({ group, label, ways });
  // A shortcut without words and a group here is a type error, so that none is left out of the help.
  const keyed: Readonly<Record<Shortcut | WindowShortcut, readonly [GroupId, string]>> = {
    select: ['tools', t('shortcuts.select')],
    distance: ['tools', t('shortcuts.distance')],
    bearing: ['tools', t('shortcuts.bearing')],
    area: ['tools', t('shortcuts.area')],
    rings: ['tools', t('shortcuts.rings')],
    text: ['tools', t('shortcuts.text')],
    draw: ['tools', t('shortcuts.draw')],
    freehand: ['tools', t('shortcuts.freehand')],
    marker: ['tools', t('shortcuts.marker')],
    sight: ['tools', t('shortcuts.sight')],
    profile: ['tools', t('shortcuts.profile')],
    view: ['tools', t('shortcuts.view')],
    finish: ['drawing', t('shortcuts.finish')],
    undoPoint: ['drawing', t('shortcuts.undoPoint')],
    undo: ['editing', t('shortcuts.undo')],
    redo: ['editing', t('shortcuts.redo')],
    duplicate: ['editing', t('shortcuts.duplicate')],
    group: ['editing', t('shortcuts.groupChosen')],
    hide: ['editing', t('shortcuts.hide')],
    showOnly: ['editing', t('shortcuts.showOnly')],
    showAll: ['editing', t('shortcuts.showAll')],
    cancel: ['drawing', t('shortcuts.cancel')],
    addLeg: ['drawing', t('shortcuts.addLeg')],
    curved: ['drawing', t('shortcuts.curved')],
    roads: ['drawing', t('shortcuts.roads')],
    addPoint: ['editing', t('shortcuts.insertPoint')],
    bend: ['editing', t('shortcuts.bend')],
    remove: ['editing', t('shortcuts.remove')],
    wholeMap: ['map', t('shortcuts.wholeMap')],
    relief: ['map', t('shortcuts.relief')],
    northUp: ['map', t('shortcuts.northUp')],
    tilt: ['map', t('shortcuts.tilt')],
    findDrawing: ['application', t('shortcuts.findDrawing')],
    drawingsPanel: ['application', t('shortcuts.drawingsPanel')],
    layersPanel: ['application', t('shortcuts.layersPanel')],
    packPanel: ['application', t('shortcuts.packPanel')],
    viewsPanel: ['application', t('shortcuts.viewsPanel')],
    sidePanel: ['application', t('shortcuts.sidePanel')],
    saveFile: ['application', t('shortcuts.saveFile')],
    print: ['application', t('shortcuts.print')],
    projects: ['application', t('shortcuts.projects')],
    studio: ['application', t('shortcuts.studio')],
    help: ['application', t('shortcuts.help')],
    diagnostics: ['application', t('shortcuts.diagnostics')],
    overlay: ['application', t('shortcuts.overlay')],
  };
  // What no key does, and the map library's own keys.
  const others: readonly (Row & { readonly group: GroupId })[] = [
    row('tools', t('shortcuts.borrow'), t('press.toolHeld')),
    row('drawing', t('shortcuts.addPoint'), t('press.click')),
    row('drawing', t('shortcuts.angles'), t('press.ctrlHeld')),
    row('drawing', t('shortcuts.noJoin'), t('press.altHeld')),
    row('drawing', t('shortcuts.place'), t('press.rightClick'), t('press.hold')),
    row('editing', t('shortcuts.choose'), t('press.click')),
    row('editing', t('shortcuts.chooseSeveral'), t('press.ctrlClick')),
    row('editing', t('shortcuts.movePoint'), t('press.drag')),
    row('editing', t('shortcuts.moveWhole'), t('press.drag')),
    row('editing', t('shortcuts.ring'), t('press.wheelOver')),
    row('editing', t('shortcuts.movePlace'), t('press.arrows'), t('press.shiftArrows')),
    row('map', t('shortcuts.pan'), t('press.spaceHeld'), t('press.wheelHeld'), t('press.arrows')),
    row('map', t('shortcuts.zoom'), t('press.wheel'), t('press.plusMinus')),
    row('map', t('shortcuts.rotate'), t('press.rightDrag'), t('press.shiftSideways')),
    row('map', t('shortcuts.tiltMap'), t('press.rightDrag'), t('press.shiftUpDown')),
  ];
  const titles: Readonly<Record<GroupId, string>> = {
    tools: t('shortcuts.tools'),
    drawing: t('shortcuts.drawing'),
    editing: t('shortcuts.editing'),
    map: t('shortcuts.map'),
    application: t('shortcuts.application'),
  };
  const [undo] = presses.undo;
  // While something is being drawn, the key that takes a change back takes its last point back.
  const doubled: Partial<Record<Shortcut, string>> = {
    finish: t('press.doubleClick'),
    ...(undo === undefined ? {} : { undoPoint: textOfPress(undo) }),
  };
  // SAFETY: the entries of a record of these names.
  const entries = Object.entries(keyed) as [
    Shortcut | WindowShortcut,
    readonly [GroupId, string],
  ][];
  const rows = [
    ...entries.map(([name, [group, label]]) => {
      if (isOfWindow(name)) {
        return row(group, label, `Ctrl + Alt + ${WINDOW_SHORTCUTS[name].replace('Key', '')}`);
      }
      const other = doubled[name];
      const ways = [...presses[name].map(textOfPress), ...(other === undefined ? [] : [other])];
      return { ...row(group, label, ...ways), ...(isChangeable(name) ? { shortcut: name } : {}) };
    }),
    ...others,
  ];
  const groups = Object.entries(titles).map(([id, title]) => ({
    title,
    rows: rows.filter(({ group }) => group === id),
  }));
  // SAFETY: one entry for each shortcut, as `keyed` holds them.
  const names = Object.fromEntries(entries.map(([name, [, label]]) => [name, label])) as Record<
    Shortcut,
    string
  >;
  return { groups, names };
}

interface ShortcutsHelpProps {
  readonly api: Pick<Api, 'settings'>;
}

function Ways({ ways }: Pick<Row, 'ways'>) {
  const { t } = useTranslation('map-canvas');
  return ways.map((way, i) => (
    <Fragment key={way}>
      {i > 0 && <span className={styles['or']}>{t('shortcuts.or')}</span>}
      <kbd className={styles['key']}>{way}</kbd>
    </Fragment>
  ));
}

/** The button with the question mark and the list of every shortcut, where the keys can be changed. */
export function ShortcutsHelp({ api }: ShortcutsHelpProps) {
  const { t } = useTranslation('map-canvas');
  const [isOpen, setIsOpen] = useState(false);
  const { groups, names } = useGroups();
  const [settings] = useState(() => keymapSettingsOf(api.settings));
  const { hasLetters, isOnButtons } = useStore(settings.store);
  const keyOf = useKeyOf();

  // From here and not from the start of the window: the keys are no part of the entry chunk.
  useEffect(() => followKeysOnButtons(api.settings, document.documentElement), [api]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (shortcutOf(event) !== 'help') return;
      event.preventDefault();
      setIsOpen(true);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <>
      <Toolbar label={t('shortcuts.group')} orientation="vertical">
        <IconButton
          label={t('shortcuts.button')}
          shortcut={keyOf('help')}
          icon={HELP}
          preventFocusOnPress
          onPress={() => {
            setIsOpen(true);
          }}
        />
      </Toolbar>
      <Dialog
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        title={t('shortcuts.title')}
        closeLabel={t('shortcuts.close')}
        size="wide"
        footer={
          <Button
            onPress={() => {
              settings.setOwn({});
            }}
          >
            {t('ownKeys.allBack')}
          </Button>
        }
      >
        <div className={styles['switches']}>
          <Switch
            label={t('ownKeys.letters')}
            description={t('ownKeys.lettersHelp')}
            isSelected={hasLetters}
            onChange={settings.setLetters}
          />
          <Switch
            label={t('ownKeys.onButtons')}
            isSelected={isOnButtons}
            onChange={settings.setOnButtons}
          />
        </div>
        {/* Takes the focus, so that the arrow keys scroll a list longer than the window. */}
        <div
          className={styles['groups']}
          role="group"
          aria-label={t('shortcuts.title')}
          tabIndex={0}
        >
          {groups.map(({ title, rows }) => (
            <section key={title} className={styles['group']}>
              <h3 className={styles['title']}>{title}</h3>
              <dl className={styles['rows']}>
                {rows.map(({ label, ways, shortcut }) => (
                  <div key={label} className={styles['row']}>
                    <dt>{label}</dt>
                    <dd className={styles['ways']}>
                      {shortcut === undefined ? (
                        <Ways ways={ways} />
                      ) : (
                        <OwnKey shortcut={shortcut} names={names} settings={settings} />
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </Dialog>
    </>
  );
}
