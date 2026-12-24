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

/** Everything that a key, the mouse or a finger does on the map, in the order it is learnt. */
function useGroups(): readonly Group[] {
  const { t } = useTranslation('map-canvas');
  // A shortcut without words here is a type error, so that none is left out of the help.
  const keyed: Readonly<Record<Shortcut | WindowShortcut, Row>> = {
    select: { label: t('shortcuts.select'), ways: [t('press.letterV')] },
    distance: { label: t('shortcuts.distance'), ways: [t('press.letterD')] },
    bearing: { label: t('shortcuts.bearing'), ways: [t('press.letterB')] },
    area: { label: t('shortcuts.area'), ways: [t('press.letterA')] },
    rings: { label: t('shortcuts.rings'), ways: [t('press.letterR')] },
    finish: { label: t('shortcuts.finish'), ways: [t('press.enter'), t('press.doubleClick')] },
    undoPoint: { label: t('shortcuts.undoPoint'), ways: [t('press.backspace'), t('press.undo')] },
    cancel: { label: t('shortcuts.cancel'), ways: [t('press.escape')] },
    addLeg: { label: t('shortcuts.addLeg'), ways: [t('press.letterL')] },
    remove: { label: t('shortcuts.remove'), ways: [t('press.delete')] },
    wholeMap: { label: t('shortcuts.wholeMap'), ways: [t('press.letterF')] },
    help: { label: t('shortcuts.help'), ways: [t('press.f1'), t('press.question')] },
    diagnostics: { label: t('shortcuts.diagnostics'), ways: [t('press.ctrlAltD')] },
    overlay: { label: t('shortcuts.overlay'), ways: [t('press.ctrlAltP')] },
  };
  const {
    select,
    distance,
    bearing,
    area,
    rings,
    wholeMap,
    help,
    diagnostics,
    overlay,
    ...drawing
  } = keyed;
  return [
    { title: t('shortcuts.tools'), rows: [select, distance, bearing, area, rings] },
    {
      title: t('shortcuts.drawing'),
      rows: [
        { label: t('shortcuts.addPoint'), ways: [t('press.click')] },
        ...Object.values(drawing),
        { label: t('shortcuts.place'), ways: [t('press.rightClick'), t('press.hold')] },
      ],
    },
    {
      title: t('shortcuts.map'),
      rows: [
        wholeMap,
        { label: t('shortcuts.pan'), ways: [t('press.wheelHeld'), t('press.arrows')] },
        { label: t('shortcuts.zoom'), ways: [t('press.wheel'), t('press.plusMinus')] },
        { label: t('shortcuts.rotate'), ways: [t('press.rightDrag'), t('press.shiftSideways')] },
        { label: t('shortcuts.tiltMap'), ways: [t('press.rightDrag'), t('press.shiftUpDown')] },
      ],
    },
    {
      title: t('shortcuts.application'),
      rows: [help, diagnostics, overlay],
    },
  ];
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
        <div className={styles['groups']}>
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
