import { Fragment, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { shortcutOf, type Shortcut, type WindowShortcut } from '@/shared/lib/index.ts';
import { Dialog, IconButton, Toolbar } from '@/shared/ui/index.ts';
import styles from './shortcuts-help.module.css';

interface Row {
  readonly label: string;
  /** Each way to do it, any of which is enough. */
  readonly ways: readonly string[];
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

/** Everything that a key, the mouse or a finger does on the map, in the order it is learnt. */
function useGroups(): readonly Group[] {
  const { t } = useTranslation('map-canvas');
  const row = (group: GroupId, label: string, ...ways: string[]) => ({ group, label, ways });
  // A shortcut without words and a group here is a type error, so that none is left out of the help.
  const keyed: Readonly<Record<Shortcut | WindowShortcut, Row & { readonly group: GroupId }>> = {
    select: row('tools', t('shortcuts.select'), t('press.letterV')),
    distance: row('tools', t('shortcuts.distance'), t('press.letterD')),
    bearing: row('tools', t('shortcuts.bearing'), t('press.letterN')),
    area: row('tools', t('shortcuts.area'), t('press.letterA')),
    rings: row('tools', t('shortcuts.rings'), t('press.letterC')),
    text: row('tools', t('shortcuts.text'), t('press.letterT')),
    draw: row('tools', t('shortcuts.draw'), t('press.letterX')),
    freehand: row('tools', t('shortcuts.freehand'), t('press.letterQ')),
    marker: row('tools', t('shortcuts.marker'), t('press.letterM')),
    sight: row('tools', t('shortcuts.sight'), t('press.letterL')),
    profile: row('tools', t('shortcuts.profile'), t('press.letterP')),
    view: row('tools', t('shortcuts.view'), t('press.letterS')),
    finish: row('drawing', t('shortcuts.finish'), t('press.enter'), t('press.doubleClick')),
    undoPoint: row('drawing', t('shortcuts.undoPoint'), t('press.backspace'), t('press.ctrlZ')),
    undo: row('application', t('shortcuts.undo'), t('press.ctrlZ')),
    redo: row('application', t('shortcuts.redo'), t('press.ctrlY'), t('press.ctrlShiftZ')),
    duplicate: row('editing', t('shortcuts.duplicate'), t('press.ctrlD')),
    cancel: row('drawing', t('shortcuts.cancel'), t('press.escape')),
    addLeg: row('drawing', t('shortcuts.addLeg'), t('press.letterE')),
    curved: row('drawing', t('shortcuts.curved'), t('press.letterU')),
    roads: row('drawing', t('shortcuts.roads'), t('press.letterH')),
    addPoint: row('editing', t('shortcuts.insertPoint'), t('press.letterI')),
    bend: row('editing', t('shortcuts.bend'), t('press.letterK')),
    remove: row('editing', t('shortcuts.remove'), t('press.delete')),
    wholeMap: row('map', t('shortcuts.wholeMap'), t('press.letterF')),
    relief: row('map', t('shortcuts.relief'), t('press.letterZ')),
    saveFile: row('application', t('shortcuts.saveFile'), t('press.ctrlS')),
    print: row('application', t('shortcuts.print'), t('press.ctrlP')),
    projects: row('application', t('shortcuts.projects'), t('press.ctrlO')),
    help: row('application', t('shortcuts.help'), t('press.f1'), t('press.question')),
    diagnostics: row('application', t('shortcuts.diagnostics'), t('press.ctrlAltD')),
    overlay: row('application', t('shortcuts.overlay'), t('press.ctrlAltP')),
  };
  // What no key does, and the map library's own keys.
  const others: readonly (Row & { readonly group: GroupId })[] = [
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
    row('map', t('shortcuts.pan'), t('press.wheelHeld'), t('press.arrows')),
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
  const rows = [...Object.values(keyed), ...others];
  return Object.entries(titles).map(([id, title]) => ({
    title,
    rows: rows.filter(({ group }) => group === id),
  }));
}

/** The button with the question mark and the list of every shortcut that it opens. */
export function ShortcutsHelp() {
  const { t } = useTranslation('map-canvas');
  const [isOpen, setIsOpen] = useState(false);
  const groups = useGroups();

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
          shortcut={t('press.f1')}
          icon={HELP}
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
      >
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
                {rows.map(({ label, ways }) => (
                  <div key={label} className={styles['row']}>
                    <dt>{label}</dt>
                    <dd className={styles['ways']}>
                      {ways.map((way, i) => (
                        <Fragment key={way}>
                          {i > 0 && <span className={styles['or']}>{t('shortcuts.or')}</span>}
                          <kbd className={styles['key']}>{way}</kbd>
                        </Fragment>
                      ))}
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
