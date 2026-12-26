import { Fragment, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useStore } from 'zustand';
import type { Api } from '@/shared/api/index.ts';
import { followKeysOnButtons, keymapSettingsOf } from '@/shared/config/index.ts';
import {
  isChangeable,
  runCommand,
  textOfPress,
  useKeymap,
  useCommands,
  useKeyOf,
  WINDOW_SHORTCUTS,
  type Shortcut,
  type WindowShortcut,
} from '@/shared/lib/index.ts';
import { Button, Dialog, IconButton, Switch, Toolbar } from '@/shared/ui/index.ts';
import { OwnKey } from './own-key.tsx';
import styles from './shortcuts-help.module.css';
import { useShortcutWords, type GroupId } from './use-shortcut-words.ts';

interface Row {
  readonly label: string;
  /** Each way to do it, any of which is enough. */
  readonly ways: readonly string[];
  /** The shortcut whose key can be changed here. */
  readonly shortcut?: Shortcut;
}

interface Group {
  /** The same in every language, so that a row keeps what it is doing when the language changes. */
  readonly id: string;
  readonly title: string;
  readonly rows: readonly Row[];
}

const LENS = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="10.5" cy="10.5" r="6.5" />
    <path d="M15.5 15.5L21 21" />
  </svg>
);
const HELP = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M9 9a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1.2-1.5 2.4M12 17.5v.5" />
    <circle cx="12" cy="12" r="9" />
  </svg>
);

const isOfWindow = (name: string): name is WindowShortcut => name in WINDOW_SHORTCUTS;

/** Everything that a key, the mouse or a finger does on the map, in the order it is learnt. */
function useGroups(): {
  readonly groups: readonly Group[];
  readonly names: Readonly<Record<Shortcut, string>>;
} {
  const { presses, hasLetters } = useKeymap();
  const { t } = useTranslation('map-canvas');
  const { titles, words } = useShortcutWords();
  const row = (group: GroupId, label: string, ...ways: string[]) => ({ group, label, ways });
  const [draw] = presses.draw;
  // What no key does, and the map library's own keys.
  const others: readonly (Row & { readonly group: GroupId })[] = [
    row('tools', t('shortcuts.borrow'), t('press.toolHeld')),
    ...(draw === undefined || !hasLetters
      ? []
      : [
          row('tools', t('shortcuts.inPalette'), t('press.thenLetter', { key: textOfPress(draw) })),
        ]),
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
    row('application', t('shortcuts.fullScreen'), t('press.fullScreen')),
    row('map', t('shortcuts.pan'), t('press.spaceHeld'), t('press.wheelHeld'), t('press.arrows')),
    row('map', t('shortcuts.zoom'), t('press.wheel'), t('press.plusMinus')),
    row('map', t('shortcuts.rotate'), t('press.rightDrag'), t('press.shiftSideways')),
    row('map', t('shortcuts.tiltMap'), t('press.rightDrag'), t('press.shiftUpDown')),
  ];
  const [undo] = presses.undo;
  // While something is being drawn, the key that takes a change back takes its last point back.
  const doubled: Partial<Record<Shortcut, string>> = {
    finish: t('press.doubleClick'),
    ...(undo === undefined ? {} : { undoPoint: textOfPress(undo) }),
  };
  // SAFETY: the entries of a record of these names.
  const entries = Object.entries(words) as [
    Shortcut | WindowShortcut,
    readonly [GroupId, string],
  ][];
  const rows = [
    ...entries.map(([name, [group, label]]) => {
      if (isOfWindow(name)) {
        return row(group, label, `Ctrl + Alt + ${WINDOW_SHORTCUTS[name].replace('Key', '')}`);
      }
      const other = doubled[name];
      const keys = presses[name].map(textOfPress);
      const [first, last] = [keys[0], keys.at(-1)];
      // The digits are one row and not nine keys.
      const isRow = name === 'goToView' && first !== undefined && last !== undefined;
      const ways = [
        ...(isRow ? [t('press.firstToLast', { first, last })] : keys),
        ...(other === undefined ? [] : [other]),
      ];
      return { ...row(group, label, ...ways), ...(isChangeable(name) ? { shortcut: name } : {}) };
    }),
    ...others,
  ];
  const groups = Object.entries(titles).map(([id, title]) => ({
    id,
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
  useCommands({
    help() {
      setIsOpen(true);
      return undefined;
    },
  });

  return (
    <>
      <Toolbar label={t('shortcuts.group')} orientation="vertical">
        <IconButton
          label={t('find.button')}
          shortcut={keyOf('find')}
          icon={LENS}
          preventFocusOnPress
          onPress={() => runCommand('find')}
        />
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
          {groups.map(({ id, title, rows }) => (
            <section key={id} className={styles['group']}>
              <h3 className={styles['title']}>{title}</h3>
              <dl className={styles['rows']}>
                {rows.map(({ label, ways, shortcut }) => (
                  <div key={shortcut ?? label} className={styles['row']}>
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
