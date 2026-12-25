/**
 * The search box: one field that finds a command, a place by its name or a position (ADR-0087).
 *
 * @remarks
 * Owns: the field, the rows under it and which of them `Enter` takes.
 * Does not own: what a command does (`shared/lib/keys/commands.ts`), the search for places
 * (`entities/ground`) or reading a position (`domain`).
 * Runs in: Electron renderer, in a chunk of its own that the first search loads.
 */
import { parseReferenceText, type Geodetic } from '@miltiadis/domain';
import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { FoundPlaces, PLACE_ZOOM, usePlaceSearch } from '@/entities/ground/index.ts';
import { mapSettingsOf } from '@/shared/config/index.ts';
import {
  offeredCommands,
  positionText,
  runCommand,
  useKeyOf,
  type Shortcut,
} from '@/shared/lib/index.ts';
import { TextField } from '@/shared/ui/index.ts';
import { foundCommands, noteCommand } from '../model/found-commands.ts';
import styles from './find-box.module.css';
import type { MapPartProps } from './part-props.ts';
import { useShortcutWords } from './use-shortcut-words.ts';

/** With a text, as many commands as leave room for the places under them. */
const MOST = 8;
/** A fit from here on is only a part of a word: a place goes before it. */
const LOOSE_FIT = 3;
/** The box is open already, and a kept view is chosen by its digit or in its list. */
const NOT_HERE: readonly Shortcut[] = ['find', 'goToView'];

/**
 * Keeps the rest of a held `Enter` from what comes after the box: the map would put a point, and a window that
 * was opened would take the name that it offers.
 */
function passOverHeldEnter(): void {
  const listening = new AbortController();
  const options = { capture: true, signal: listening.signal };
  const end = (): void => {
    listening.abort();
  };
  window.addEventListener(
    'keydown',
    (event) => {
      if (!event.repeat) end();
      else {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    options,
  );
  window.addEventListener('keyup', end, options);
  // Of the window itself, which then hears no `keyup`; the fields that lose the focus are heard here too.
  window.addEventListener(
    'blur',
    ({ target }) => {
      if (target === window) end();
    },
    options,
  );
}

interface FindBoxProps extends MapPartProps {
  /** Closes it and gives the keyboard back to the map. */
  readonly onClose: () => void;
}

export function FindBox({ map, packs, api, onClose }: FindBoxProps) {
  const { t } = useTranslation('map-canvas');
  const keyOf = useKeyOf();
  const { titles, words } = useShortcutWords();
  const [text, setText] = useState('');
  const box = useRef<HTMLElement>(null);
  const { pack } = useSyncExternalStore(packs.store.subscribe, packs.store.getState);
  const settings = mapSettingsOf(api.settings);
  const { system, digits } = useSyncExternalStore(
    settings.store.subscribe,
    settings.store.getState,
  );
  // As it was opened: a command that comes or goes would move the rows under a pointer.
  const [offered] = useState(() => {
    const now = offeredCommands().filter((each) => !NOT_HERE.includes(each));
    const order = Object.keys(words);
    return now.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  });

  const read = parseReferenceText(text, system);
  const at = read.ok ? read.value.position : null;
  const { found, isReading } = usePlaceSearch(map, pack?.manifest ?? null, at === null ? text : '');
  const all = at === null ? foundCommands(offered, (each) => words[each][1], text) : [];
  const commands = text.trim() === '' ? all : all.slice(0, MOST);
  const arePlacesFirst = found.length > 0 && (commands[0]?.fit ?? LOOSE_FIT) >= LOOSE_FIT;

  // A press beside it lets it go, as with a menu; the press still does what it does there.
  useEffect(() => {
    const onPress = ({ target }: PointerEvent): void => {
      if (target instanceof Node && box.current?.contains(target) === false) onClose();
    };
    window.addEventListener('pointerdown', onPress, true);
    return () => {
      window.removeEventListener('pointerdown', onPress, true);
    };
  }, [onClose]);

  const goTo = (position: Geodetic, zoom?: number): void => {
    passOverHeldEnter();
    onClose();
    map?.camera.flyTo(position, zoom);
  };
  const run = (shortcut: Shortcut): void => {
    // First, so that a command which opens a window or a field has the last word on the keyboard.
    passOverHeldEnter();
    onClose();
    noteCommand(shortcut);
    runCommand(shortcut);
  };
  const step = (by: number): boolean => {
    const stops = [...(box.current?.querySelectorAll<HTMLElement>('input, ul button') ?? [])];
    const next = stops[stops.findIndex((stop) => stop === document.activeElement) + by];
    next?.focus();
    return next !== undefined;
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    const by = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
    } else if (by === 0 || !step(by)) return;
    event.preventDefault();
  };

  const rows = commands.map(({ shortcut }, i) => {
    const [group, name] = words[shortcut];
    const key = keyOf(shortcut);
    return (
      <li key={shortcut}>
        <button
          type="button"
          className={styles['row']}
          data-first={(i === 0 && !arePlacesFirst) || undefined}
          onClick={() => {
            run(shortcut);
          }}
        >
          <span>{name}</span> <span className={styles['of']}>{titles[group]}</span>{' '}
          {key !== undefined && <kbd className={styles['key']}>{key}</kbd>}
        </button>
      </li>
    );
  });
  const places = map !== null && found.length > 0 && (
    <FoundPlaces
      map={map}
      found={found}
      isFirst={arePlacesFirst}
      onChoose={(place) => {
        goTo(place.at, Math.max(map.camera.view().zoom, PLACE_ZOOM));
      }}
    />
  );
  const isNone = text.trim() !== '' && at === null && rows.length === 0 && found.length === 0;
  return (
    <section
      ref={box}
      className={styles['find']}
      role="dialog"
      aria-label={t('find.title')}
      onKeyDownCapture={onKeyDown}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          box.current?.querySelector<HTMLElement>('ul button[data-first]')?.click();
        }}
      >
        <TextField
          label={t('find.title')}
          isLabelHidden
          placeholder={t('find.placeholder')}
          value={text}
          onChange={setText}
          autoFocus
        />
      </form>
      <div className={styles['found']}>
        {at !== null && (
          <ul className={styles['rows']} aria-label={t('find.position')}>
            <li>
              <button
                type="button"
                className={styles['row']}
                data-first
                onClick={() => {
                  goTo(at);
                }}
              >
                {t('find.goTo', { position: positionText(system, at, digits).text ?? text })}
              </button>
            </li>
          </ul>
        )}
        {arePlacesFirst && places}
        {rows.length > 0 && (
          <ul className={styles['rows']} aria-label={t('find.commands')}>
            {rows}
          </ul>
        )}
        {!arePlacesFirst && places}
        {/* On the page before its text, since a reader hears only what changes in it. */}
        <p className={styles['none']} role="status">
          {isNone && (isReading ? t('find.reading') : t('find.none'))}
        </p>
      </div>
      <p className={styles['note']}>{t('find.help')}</p>
    </section>
  );
}
