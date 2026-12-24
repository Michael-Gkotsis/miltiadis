/**
 * The position under the pointer as a reference, and go-to behind it (M1 plan 4.11, 8).
 *
 * @remarks
 * Owns: the text of the readout, written straight into its element at most once a frame (or why the
 * reference system has none there), and the form that moves the view to a typed position.
 * Does not own: where the pointer is (`shared/map-adapter`), the text of a reference (`shared/lib`)
 * or reading what was typed (`../lib/go-to.ts`).
 * Runs in: Electron renderer.
 */
import { REFERENCE_SYSTEMS, type Geodetic, type ReferenceSystemId } from '@miltiadis/domain';
import { useEffect, useRef, useState, useSyncExternalStore, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton } from 'react-aria-components/Button';
import type { MapSettingsStore } from '@/shared/config/index.ts';
import { positionText } from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { Button, Popover, TextField, VisuallyHidden } from '@/shared/ui/index.ts';
import { readGoTo, type GoToProblem } from '../lib/go-to.ts';
import styles from './status-bar.module.css';

interface ReadoutProps {
  readonly map: MapAdapter | null;
  readonly settings: MapSettingsStore;
}

/** The words for each reason a text is no position; a key is written out where it is used. */
function useProblems(system: ReferenceSystemId): Record<GoToProblem, string> {
  const { t } = useTranslation('status-bar');
  const { name } = REFERENCE_SYSTEMS[system];
  return {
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

function GoToForm({ map, settings, onDone }: ReadoutProps & { readonly onDone: () => void }) {
  const { t } = useTranslation('status-bar');
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<GoToProblem>();
  const { system } = useSyncExternalStore(settings.store.subscribe, settings.store.getState);
  const problems = useProblems(system);
  const go = (): void => {
    const read = readGoTo(text, system);
    if (!read.ok) {
      setProblem(read.problem);
      return;
    }
    map?.camera.flyTo(read.position);
    onDone();
  };
  return (
    <form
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
        isMono
      />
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
export function PositionReadout({ map, settings }: ReadoutProps) {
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
        settings={settings}
        onDone={() => {
          setIsOpen(false);
        }}
      />
    </Popover>
  );
}
