/**
 * The position under the pointer as a reference, and go-to behind it (M1 plan 4.11, 8).
 *
 * @remarks
 * Owns: the text of the readout, written straight into its element at most once a frame (or why the
 * reference system has none there), and the form that moves the view to a typed position
 * or to a place by its name.
 * Does not own: where the pointer is (`shared/map-adapter`), the text of a reference (`shared/lib`)
 * or reading what was typed (`../lib/go-to.ts`).
 * Runs in: Electron renderer.
 */
import {
  REFERENCE_SYSTEMS,
  type Geodetic,
  type PackManifest,
  type ReferenceSystemId,
} from '@miltiadis/domain';
import { useEffect, useRef, useState, useSyncExternalStore, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton } from 'react-aria-components/Button';
import { FoundPlaces, usePlaceSearch } from '@/features/terrain-tools/index.ts';
import type { MapSettingsStore } from '@/shared/config/index.ts';
import { positionText } from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { Button, Popover, TextField, VisuallyHidden } from '@/shared/ui/index.ts';
import { readGoTo, type GoToProblem } from '../lib/go-to.ts';
import styles from './status-bar.module.css';

/** Why nothing was found for a text. */
type Problem = GoToProblem | 'name';

/** About 1:35,000: a town fills the view, a village stands with the ground round it. */
const PLACE_ZOOM = 12.5;

/** Whether a text can only be a name: a position has digits. */
const isName = (text: string): boolean => /\p{L}/u.test(text) && !/\d/.test(text);

interface ReadoutProps {
  /** The open pack, whose places can be found by name. */
  readonly pack: PackManifest | null;
  readonly map: MapAdapter | null;
  readonly settings: MapSettingsStore;
}

/** The words for each reason a text is no position; a key is written out where it is used. */
function useProblems(system: ReferenceSystemId): Record<Problem, string> {
  const { t } = useTranslation('status-bar');
  const { name } = REFERENCE_SYSTEMS[system];
  return {
    name: t('goTo.error.name'),
    syntax: system === 'ggrs87-tm87' ? t('goTo.error.syntaxTm87') : t('goTo.error.syntax'),
    range: t('goTo.error.range'),
    zone: t('goTo.error.zone'),
    otherSystem: t('goTo.error.otherSystem', { system: name }),
    degreesDatum: t('goTo.error.degreesDatum'),
    mgrsSyntax: t('goTo.error.mgrsSyntax'),
    mgrsZone: t('goTo.error.mgrsZone'),
    mgrsBand: t('goTo.error.mgrsBand'),
    mgrsSquare: t('goTo.error.mgrsSquare'),
    mgrsDigits: t('goTo.error.mgrsDigits'),
    mgrsPolar: t('goTo.error.mgrsPolar'),
  };
}

function GoToForm({ map, pack, settings, onDone }: ReadoutProps & { readonly onDone: () => void }) {
  const { t } = useTranslation('status-bar');
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<Problem>();
  const { system } = useSyncExternalStore(settings.store.subscribe, settings.store.getState);
  const problems = useProblems(system);
  const read = readGoTo(text, system);
  // What reads as a position is one, though a place may have it in its name.
  const { found, isReading } = usePlaceSearch(map, pack, read.ok ? '' : text);
  const form = useRef<HTMLFormElement>(null);
  const goTo = (position: Geodetic): void => {
    map?.camera.flyTo(position);
    onDone();
  };
  /** A place that was looked for on a view of the whole pack is shown near enough to see it. */
  const goToPlace = ({ at }: { readonly at: Geodetic }): void => {
    map?.camera.flyTo(at, Math.max(map.camera.view().zoom, PLACE_ZOOM));
    onDone();
  };
  const go = (): void => {
    const [first] = found;
    if (read.ok) goTo(read.position);
    else if (first !== undefined) goToPlace(first);
    else setProblem(isName(text) ? 'name' : read.problem);
  };
  /** Up and down between the field and the rows below it. */
  const step = (by: number): boolean => {
    const stops = [...(form.current?.querySelectorAll<HTMLElement>('input, ul button') ?? [])];
    const at = stops.findIndex((stop) => stop === document.activeElement);
    const next = at < 0 ? undefined : stops[at + by];
    next?.focus();
    return next !== undefined;
  };
  return (
    <form
      ref={form}
      onKeyDown={(event) => {
        const by = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
        if (by !== 0 && step(by)) event.preventDefault();
      }}
      className={styles['goTo']}
      onSubmit={(event: SubmitEvent) => {
        event.preventDefault();
        go();
      }}
    >
      <TextField
        label={t('goTo.field')}
        placeholder={system === 'ggrs87-tm87' ? t('goTo.exampleTm87') : t('goTo.example')}
        description={
          system === 'ggrs87-tm87'
            ? t('goTo.readsTm87')
            : t('goTo.readsMgrs', { system: REFERENCE_SYSTEMS[system].name })
        }
        value={text}
        onChange={(next) => {
          setText(next);
          setProblem(undefined);
        }}
        {...(problem === undefined ? {} : { error: problems[problem] })}
        autoFocus
      />
      {map !== null && found.length > 0 && (
        <FoundPlaces map={map} found={found} onChoose={goToPlace} />
      )}
      {isReading && isName(text) && (
        <p className={styles['reading']} role="status">
          {t('goTo.reading')}
        </p>
      )}
      <Button variant="primary" onPress={go}>
        {t('goTo.go')}
      </Button>
    </form>
  );
}

/**
 * The reference under the pointer, or of the centre of the view while it is off the map. The system's
 * name stands beside it, in `SystemChoice`; here it is only read.
 */
export function PositionReadout({ map, pack, settings }: ReadoutProps) {
  const { t } = useTranslation('status-bar');
  const { system, digits } = useSyncExternalStore(
    settings.store.subscribe,
    settings.store.getState,
  );
  const [isOpen, setIsOpen] = useState(false);
  const centreRef = useRef<HTMLSpanElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const text = textRef.current;
    const centre = centreRef.current;
    if (map === null || text === null || centre === null) return;
    const at = new Float64Array(2);
    const write = (): void => {
      const isPointer = map.pointer.latest(at);
      let position: Geodetic;
      if (isPointer) position = { latDeg: at[1] ?? 0, lonDeg: at[0] ?? 0 };
      else {
        const { latE7, lonE7 } = map.getCenterE7();
        position = { latDeg: latE7 / 1e7, lonDeg: lonE7 / 1e7 };
      }
      // It keeps its room: the buttons beside it must not move under a pointer on its way to them.
      centre.toggleAttribute('data-off', isPointer);
      const shown = positionText(system, position, digits);
      text.toggleAttribute('data-words', shown.text === null);
      if (shown.text !== null) text.textContent = shown.text;
      else if (shown.isOutsideArea) {
        text.textContent = t('outsideArea', { system: REFERENCE_SYSTEMS[system].name });
      } else text.textContent = t('noReference');
    };
    write();
    return map.pointer.onChange(write);
  }, [map, system, digits, t]);

  return (
    <Popover
      label={t('goTo.label')}
      placement="top"
      isOpen={isOpen}
      onOpenChange={setIsOpen}
      trigger={
        <AriaButton className={styles['button'] ?? ''}>
          <span className={styles['face']}>
            <VisuallyHidden>{t('goTo.open')} </VisuallyHidden>
            <span ref={centreRef} className={styles['centre']}>
              {t('centre')}{' '}
            </span>
            <span ref={textRef} className={styles['reference']} data-readout>
              —
            </span>
            <VisuallyHidden> {REFERENCE_SYSTEMS[system].name}</VisuallyHidden>
          </span>
        </AriaButton>
      }
    >
      <GoToForm
        map={map}
        pack={pack}
        settings={settings}
        onDone={() => {
          setIsOpen(false);
        }}
      />
    </Popover>
  );
}
