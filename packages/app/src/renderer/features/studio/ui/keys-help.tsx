import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { textOfPress } from '@/shared/lib/index.ts';
import { Dialog } from '@/shared/ui/index.ts';
import { STUDIO_KEYS, type StudioKey } from '../lib/studio-keys.ts';
import styles from './keys-help.module.css';

type GroupId = 'playing' | 'step' | 'making' | 'seeing';

interface KeysHelpProps {
  readonly isOpen: boolean;
  readonly onOpenChange: (isOpen: boolean) => void;
}

/** The list of every key of the studio. */
export function KeysHelp({ isOpen, onOpenChange }: KeysHelpProps) {
  const { t } = useTranslation('studio');
  // A key without words and a group here is a type error, so that none is left out.
  const keyed: Readonly<Record<StudioKey, readonly [GroupId, string]>> = {
    play: ['playing', t('keys.play')],
    back: ['playing', t('keys.back')],
    halt: ['playing', t('keys.halt')],
    on: ['playing', t('keys.on')],
    slower: ['playing', t('keys.slower')],
    faster: ['playing', t('keys.faster')],
    repeat: ['playing', t('keys.repeat')],
    frameBack: ['playing', t('keys.frameBack')],
    frameOn: ['playing', t('keys.frameOn')],
    secondBack: ['playing', t('keys.secondBack')],
    secondOn: ['playing', t('keys.secondOn')],
    edgeBack: ['playing', t('keys.edgeBack')],
    edgeOn: ['playing', t('keys.edgeOn')],
    start: ['playing', t('keys.start')],
    end: ['playing', t('keys.end')],
    thingBefore: ['step', t('keys.thingBefore')],
    thingAfter: ['step', t('keys.thingAfter')],
    appears: ['step', t('keys.appears')],
    changes: ['step', t('keys.changes')],
    leaves: ['step', t('keys.leaves')],
    changeHere: ['step', t('keys.changeHere')],
    beginHere: ['step', t('keys.beginHere')],
    endHere: ['step', t('keys.endHere')],
    earlierFrame: ['step', t('keys.earlierFrame')],
    laterFrame: ['step', t('keys.laterFrame')],
    earlierSecond: ['step', t('keys.earlierSecond')],
    laterSecond: ['step', t('keys.laterSecond')],
    follow: ['step', t('keys.follow')],
    duplicate: ['step', t('keys.duplicate')],
    copyWay: ['step', t('keys.copyWay')],
    useWay: ['step', t('keys.useWay')],
    remove: ['step', t('keys.remove')],
    removeClosing: ['step', t('keys.removeClosing')],
    letGo: ['step', t('keys.letGo')],
    thing: ['making', t('keys.thing')],
    words: ['making', t('keys.words')],
    takeView: ['making', t('keys.takeView')],
    film: ['making', t('keys.film')],
    picture: ['making', t('keys.picture')],
    help: ['making', t('keys.help')],
    whole: ['seeing', t('keys.whole')],
    closer: ['seeing', t('keys.closer')],
    farther: ['seeing', t('keys.farther')],
    mapWest: ['seeing', t('keys.mapWest')],
    mapEast: ['seeing', t('keys.mapEast')],
    mapNorth: ['seeing', t('keys.mapNorth')],
    mapSouth: ['seeing', t('keys.mapSouth')],
  };
  const titles: Readonly<Record<GroupId, string>> = {
    playing: t('keys.groups.playing'),
    step: t('keys.groups.step'),
    making: t('keys.groups.making'),
    seeing: t('keys.groups.seeing'),
  };
  // SAFETY: the entries of a record of these names.
  const entries = Object.entries(keyed) as [StudioKey, readonly [GroupId, string]][];
  return (
    <Dialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={t('keys.title')}
      closeLabel={t('keys.close')}
      size="wide"
    >
      <p className={styles['held']}>{t('keys.held')}</p>
      {/* Takes the focus, so that the arrow keys scroll a list longer than the window. */}
      <div className={styles['groups']} role="group" aria-label={t('keys.title')} tabIndex={0}>
        {Object.entries(titles).map(([group, title]) => (
          <section key={group}>
            <h3 className={styles['title']}>{title}</h3>
            <dl className={styles['rows']}>
              {entries
                .filter(([, [of]]) => of === group)
                .map(([name, [, label]]) => (
                  <div key={name} className={styles['row']}>
                    <dt>{label}</dt>
                    <dd className={styles['ways']}>
                      {STUDIO_KEYS[name].map((press, i) => (
                        <Fragment key={textOfPress(press)}>
                          {i > 0 && <span>{t('keys.or')}</span>}
                          <kbd className={styles['key']}>{textOfPress(press)}</kbd>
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
  );
}
