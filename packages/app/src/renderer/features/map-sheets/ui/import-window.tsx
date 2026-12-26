import { useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { Dialog as WholeWindow } from 'react-aria-components/Dialog';
import { Heading } from 'react-aria-components/Heading';
import { Modal, ModalOverlay } from 'react-aria-components/Modal';
import { useTranslation } from 'react-i18next';
import type { OpenPack } from '@/entities/terrain-pack/index.ts';
import { GuideLink } from '@/shared/guide-door/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { Button, Callout, CLOSE_GLYPH, IconButton } from '@/shared/ui/index.ts';
import { dpisFor, type Placing, type PlacingState } from '../model/placing.ts';
import { FileStep } from './file-step.tsx';
import styles from './map-sheets.module.css';
import { MapView } from './map-view.tsx';
import { PointsPanel } from './points-panel.tsx';
import { SheetView } from './sheet-view.tsx';

interface PartProps {
  readonly placing: Placing;
  readonly state: PlacingState;
}

function Steps({ step }: Pick<PlacingState, 'step'>) {
  const { t } = useTranslation('map-sheets');
  const names = [t('window.file'), t('window.place'), t('window.onMap')];
  const at = step === 'file' ? 0 : 1;
  return (
    <ol className={styles['stepper']} aria-label={t('window.steps')}>
      {names.map((name, i) => (
        <li
          key={name}
          data-state={i < at ? 'done' : i === at ? 'now' : 'waiting'}
          {...(i === at ? { 'aria-current': 'step' } : {})}
          {...(i < at ? { 'aria-label': t('window.done', { step: name }) } : {})}
        >
          <span className={styles['number']} aria-hidden="true">
            {i < at ? null : i + 1}
          </span>
          {name}
        </li>
      ))}
    </ol>
  );
}

function Fault({ state }: Pick<PartProps, 'state'>) {
  const { t } = useTranslation('map-sheets');
  const { fault } = state;
  if (fault === null) return null;
  const reasons = {
    unknown: t('fault.unknown'),
    damaged: t('fault.damaged'),
    locked: t('fault.locked'),
    'too-large': t('fault.tooLarge'),
    'no-place': t('fault.noPlace'),
    pieces: t('fault.pieces'),
    gone: t('fault.gone'),
    'too-many': t('fault.tooMany'),
    'no-space': t('fault.noSpace'),
    'tools-missing': t('fault.toolsMissing'),
    failed: t('fault.failed'),
  } as const;
  return (
    <div className={styles['fault']}>
      <Callout tone="danger" role="alert" title={t('fault.title')}>
        {reasons[fault.reason]}
      </Callout>
      {fault.details !== '' && (
        <details>
          <summary>{t('fault.details')}</summary>
          <pre>{fault.details}</pre>
        </details>
      )}
    </div>
  );
}

/** What is under way, with a button that stops it. */
function Work({ placing, state }: PartProps) {
  const { t } = useTranslation('map-sheets');
  const words = {
    reading: t('work.reading'),
    looking: t('work.looking'),
    preparing: t('work.preparing'),
    building: t('work.building'),
  };
  const { work } = state;
  return (
    <>
      <span role="status" className={styles['work']}>
        {work === null ? '' : words[work]}
      </span>
      {(work === 'preparing' || work === 'building') && (
        <Button onPress={placing.stop}>{t('work.stop')}</Button>
      )}
    </>
  );
}

function Foot({ placing, state }: PartProps) {
  const { t } = useTranslation('map-sheets');
  const { step, work, file, look, sheet, words, judged, isByFile } = state;
  const hint = work !== null ? '' : step === 'file' ? t('file.local') : t('place.foot');
  const isNamed = words.name.trim() !== '';
  const canGo =
    work === null &&
    isNamed &&
    file !== null &&
    (file.outcome === 'picture' || (look !== null && dpisFor(look).length > 0));
  const canBuild =
    work === null && isNamed && sheet !== null && (isByFile || judged.placement !== null);
  return (
    <footer className={styles['foot']}>
      <Work placing={placing} state={state} />
      <span className={styles['footHint']}>{hint}</span>
      {step === 'file' ? (
        <>
          <Button onPress={placing.close}>{t('file.cancel')}</Button>
          <Button variant="primary" isDisabled={!canGo} onPress={() => void placing.prepare()}>
            {t('file.go')}
          </Button>
        </>
      ) : (
        <>
          <Button isDisabled={work !== null || file === null} onPress={placing.back}>
            {t('place.back')}
          </Button>
          <Button variant="primary" isDisabled={!canBuild} onPress={() => void placing.build()}>
            {t('place.build')}
          </Button>
        </>
      )}
    </footer>
  );
}

/** Takes what is dropped on the window, before the workspace does. */
function useDrop(placing: Placing) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = box.current;
    if (element === null) return undefined;
    const drop = (event: DragEvent): void => {
      const file = event.dataTransfer?.files[0];
      if (file === undefined) return;
      event.preventDefault();
      event.stopPropagation();
      if (placing.store.getState().step === 'file') void placing.choose({ by: 'drop', file });
    };
    element.addEventListener('drop', drop);
    return () => {
      element.removeEventListener('drop', drop);
    };
  }, [placing]);
  return box;
}

interface ImportWindowProps {
  readonly placing: Placing;
  readonly map: MapAdapter;
  readonly pack: OpenPack;
}

function Content({ placing, map, pack, state }: ImportWindowProps & PartProps): ReactNode {
  const { t } = useTranslation('map-sheets');
  const { t: guide } = useTranslation('guide');
  const { step, sheet, replaces, words } = state;
  const box = useDrop(placing);
  const { utmZone, hemisphere } = pack.manifest.frame;
  return (
    <div ref={box} className={styles['window']}>
      <header className={styles['bar']}>
        <Heading slot="title" className={styles['title'] ?? ''}>
          {replaces === null ? t('window.title') : t('window.titleAnew', { name: words.name })}
        </Heading>
        <Steps step={step} />
        <GuideLink to={step === 'file' ? 'mapSheet' : 'sheetPoints'} isInWindow>
          {guide('links.guide')}
        </GuideLink>
        <IconButton label={t('window.close')} words="" icon={CLOSE_GLYPH} onPress={placing.close} />
      </header>
      <Fault state={state} />
      {step === 'file' ? (
        <div className={styles['body']}>
          <FileStep placing={placing} state={state} />
        </div>
      ) : (
        <div className={styles['halves']}>
          {sheet !== null && (
            <>
              {/* Another picture is another sheet: it is shown whole again. */}
              <SheetView key={sheet.view} placing={placing} sheet={sheet} state={state} />
              <MapView
                map={map}
                placing={placing}
                sheet={sheet}
                state={state}
                isSouth={hemisphere === 'S'}
              />
              <PointsPanel
                placing={placing}
                sheet={sheet}
                state={state}
                packZone={utmZone}
                isSouth={hemisphere === 'S'}
              />
            </>
          )}
        </div>
      )}
      <Foot placing={placing} state={state} />
    </div>
  );
}

/** The window "Import map sheet": a dialog for the file, and all of the window for placing it. */
export function ImportWindow({ placing, map, pack }: ImportWindowProps) {
  const state = useSyncExternalStore(placing.store.subscribe, placing.store.getState);
  if (!state.isOpen) return null;
  return (
    <ModalOverlay isOpen onOpenChange={placing.close} className={styles['overlay'] ?? ''}>
      <Modal className={styles['modal'] ?? ''} data-step={state.step}>
        <WholeWindow className={styles['dialog'] ?? ''}>
          <Content placing={placing} map={map} pack={pack} state={state} />
        </WholeWindow>
      </Modal>
    </ModalOverlay>
  );
}
