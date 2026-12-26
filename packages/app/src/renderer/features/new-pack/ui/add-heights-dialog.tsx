import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { datumName, type OpenPack } from '@/entities/terrain-pack/index.ts';
import type { BuildFailureCode } from '@/shared/api/index.ts';
import { GuideLink } from '@/shared/guide-door/index.ts';
import { formatMeasure } from '@/shared/lib/index.ts';
import { Button, Callout, Dialog, ProgressBar, TextField } from '@/shared/ui/index.ts';
import {
  canAdd,
  dayOf,
  HEIGHTS_STEPS,
  isInPack,
  type AddHeightsModel,
  type AddHeightsState,
  type Adding,
} from '../model/add-heights.ts';
import { heightsOf } from '../model/files.ts';
import { FilesPicture, reachOf } from './area-picture.tsx';
import { FilesStep } from './files-step.tsx';
import { DatumField, ErrorField, SourceFields } from './heights-fields.tsx';
import styles from './new-pack.module.css';
import { Steps } from './steps.tsx';
import { useWords } from './words.ts';

const STEP_ORDER = ['files', 'details', 'add'] as const;

interface StepProps {
  readonly model: AddHeightsModel;
  readonly state: AddHeightsState;
}

/** Rows of a term and its value. */
function Facts({ rows }: { readonly rows: readonly (readonly [string, string])[] }) {
  return (
    <dl className={styles['facts']}>
      {rows.map(([term, value]) => (
        <div key={term} className={styles['fact']}>
          <dt>{term}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Step 2: what was found in the files, and what the planner says about them. */
function DetailsStep({ model, state, pack }: StepProps & { readonly pack: OpenPack | null }) {
  const { t, i18n } = useTranslation('add-heights');
  const { cell, whole } = useWords();
  const { files, picture, name, acquiredOn, source } = state;
  const heights = heightsOf(files);
  const [finest] = heights;
  if (finest === undefined) return null;
  const datum = finest.verticalDatum;
  return (
    <div className={styles['columns']}>
      <div className={styles['column']}>
        {picture !== null && (
          <FilesPicture view={picture.view} picture={picture} files={reachOf(heights)} />
        )}
        <Facts
          rows={[
            [t('found.system'), finest.crs],
            [t('found.cell'), t('metres', { value: cell(finest.cellMm) })],
            [
              t('found.range'),
              t(heights.some(({ isSampled }) => isSampled) ? 'found.sampleOf' : 'found.rangeOf', {
                min: whole(Math.min(...heights.map(({ minM }) => minM))),
                max: whole(Math.max(...heights.map(({ maxM }) => maxM))),
              }),
            ],
            [
              t('found.datum'),
              datum === null ? t('found.notStated') : datumName(datum, i18n.language),
            ],
          ]}
        />
        {isInPack(files, pack) ? (
          <p className={styles['muted']}>{t('details.what')}</p>
        ) : (
          <Callout tone="danger" role="status">
            {t('details.outside')}
          </Callout>
        )}
      </div>
      <div className={styles['column']}>
        <TextField
          label={t('details.name')}
          value={name}
          onChange={(typed) => {
            model.change({ name: typed.slice(0, 120) });
          }}
          {...(name.trim() === '' ? { error: t('details.nameMissing') } : {})}
        />
        <DatumField
          files={files}
          datum={state.datum}
          onChange={(chosen) => {
            model.change({ datum: chosen });
          }}
        />
        <ErrorField
          files={files}
          verticalError={state.verticalError}
          onChange={(verticalError) => {
            model.change({ verticalError });
          }}
        />
        <TextField
          label={t('details.acquired')}
          value={acquiredOn}
          onChange={(typed) => {
            model.change({ acquiredOn: typed });
          }}
          {...(dayOf(acquiredOn) === undefined
            ? { error: t('details.acquiredWrong') }
            : { description: t('details.acquiredHow') })}
        />
        <SourceFields
          source={source}
          onChange={(changed) => {
            model.change({ source: changed });
          }}
        />
      </div>
    </div>
  );
}

function Running({ step }: Extract<Adding, { kind: 'running' }>) {
  const { t } = useTranslation('add-heights');
  const names = {
    files: t('add.step.files'),
    heights: t('add.step.heights'),
    grid: t('add.step.grid'),
  };
  const at = HEIGHTS_STEPS.findIndex((name) => name === step);
  const now = HEIGHTS_STEPS[at] ?? 'files';
  return (
    <>
      <ProgressBar
        label={t('add.running')}
        value={(100 * (Math.max(0, at) + 0.5)) / HEIGHTS_STEPS.length}
        valueText={names[now]}
      />
      <p className={styles['muted']}>{t('add.goesOn')}</p>
    </>
  );
}

/** How the added heights meet those of the pack along their edge. */
function Added({ patch, cellMm, packErrorMm }: Extract<Adding, { kind: 'added' }>) {
  const { t, i18n } = useTranslation('add-heights');
  const { cell } = useWords();
  const { seam, name } = patch;
  const metres = (mm: number): string =>
    t('metres', { value: formatMeasure(i18n.language, mm / 1000, 2) });
  const { meanOffsetMm } = seam;
  const isApart = packErrorMm !== null && Math.abs(meanOffsetMm) > 2 * packErrorMm;
  return (
    <div role="status" className={styles['column']}>
      <h3 className={styles['title']}>{t('added.title', { name })}</h3>
      <p className={styles['text']}>{t('added.text', { cell: cell(cellMm) })}</p>
      {seam.samples === 0 ? (
        <p className={styles['text']}>{t('added.noEdge')}</p>
      ) : (
        <>
          <h4 className={styles['heading']}>{t('added.edge')}</h4>
          <Facts
            rows={[
              [t('added.mean'), metres(meanOffsetMm)],
              [t('added.rms'), metres(seam.rmsOffsetMm)],
              [t('added.p95'), metres(seam.p95AbsOffsetMm)],
              [t('added.max'), metres(seam.maxAbsOffsetMm)],
            ]}
          />
        </>
      )}
      {isApart && (
        <Callout tone="warning">
          {t('added.apart', {
            offset: metres(Math.abs(meanOffsetMm)),
            way: meanOffsetMm < 0 ? 'low' : 'high',
          })}
        </Callout>
      )}
    </div>
  );
}

function useFailure(code: BuildFailureCode): string {
  const { t } = useTranslation('add-heights');
  switch (code) {
    case 'no-space':
      return t('failed.noSpace');
    case 'no-heights':
      return t('details.outside');
    case 'datums-apart':
      return t('failed.datumsApart');
    case 'tools-missing':
      return t('failed.toolsMissing');
    case 'too-large':
    // One lot of heights is added at a time, and a new pack does not stand in its way.
    case 'busy':
    case 'failed':
      return t('failed.failed');
  }
}

function Failed({ code, details }: Extract<Adding, { kind: 'failed' }>) {
  const { t } = useTranslation('add-heights');
  const why = useFailure(code);
  return (
    <>
      <h3 className={styles['title']}>{t('failed.title')}</h3>
      <Callout tone="danger" role="alert">
        {why}
      </Callout>
      <p className={styles['text']}>{t('failed.kept')}</p>
      {details !== '' && (
        <details className={styles['details']}>
          <summary>{t('failed.details')}</summary>
          <pre tabIndex={0}>{details}</pre>
        </details>
      )}
    </>
  );
}

/** The dialog "Add better heights". */
export function AddHeightsDialog({
  model,
  state,
  pack,
}: StepProps & { readonly pack: OpenPack | null }) {
  const { t } = useTranslation('add-heights');
  const { t: guide } = useTranslation('guide');
  const { step, files, adding } = state;
  const button = (label: string, onPress: () => void, isPrimary = false, isDisabled = false) => (
    <Button variant={isPrimary ? 'primary' : 'default'} isDisabled={isDisabled} onPress={onPress}>
      {label}
    </Button>
  );
  const add = (): void => void model.add();

  let content: ReactNode = null;
  let footer: ReactNode = null;
  if (step === 'files') {
    const isReady = heightsOf(files).length > 0 && state.reading === null;
    content = <FilesStep model={model} state={state} isHeightsOnly />;
    footer = (
      <>
        {button(t('cancel'), () => void model.discard())}
        {button(t('next'), model.toDetails, true, !isReady)}
      </>
    );
  } else if (step === 'details') {
    content = <DetailsStep model={model} state={state} pack={pack} />;
    footer = (
      <>
        {button(t('back'), model.back)}
        {button(t('details.add'), add, true, !canAdd(state, pack))}
      </>
    );
  } else if (adding?.kind === 'running') {
    content = <Running {...adding} />;
    footer = (
      <>
        {button(t('add.stop'), () => void model.stop())}
        {button(t('close'), model.hide)}
      </>
    );
  } else if (adding?.kind === 'added') {
    const { patchId } = adding.patch;
    content = <Added {...adding} />;
    footer = (
      <>
        {button(t('added.remove'), () => {
          model.hide();
          void model.takeAway(patchId);
        })}
        {button(t('added.done'), model.hide, true)}
      </>
    );
  } else if (adding?.kind === 'failed') {
    content = <Failed {...adding} />;
    footer = (
      <>
        {button(t('back'), model.back)}
        {button(t('failed.retry'), add, true, !canAdd(state, pack))}
      </>
    );
  }

  return (
    <Dialog
      isOpen={state.isOpen}
      onOpenChange={(isOpen) => {
        if (!isOpen) model.hide();
      }}
      size={step === 'add' ? 'wide' : 'large'}
      title={t('title')}
      headerLink={
        <GuideLink to="betterHeights" isInWindow>
          {guide('links.guide')}
        </GuideLink>
      }
      closeLabel={t('close')}
      footer={footer}
    >
      <Steps
        steps={[t('steps.files'), t('steps.details'), t('steps.add')]}
        at={STEP_ORDER.indexOf(step)}
      />
      {content}
    </Dialog>
  );
}
