import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { ItemId } from '@miltiadis/domain';
import { Button, Dialog } from '@/shared/ui/index.ts';
import {
  canBuild,
  heightsOf,
  usableOf,
  type NewPackModel,
  type NewPackState,
} from '../model/new-pack.ts';
import { AreaStep, Sources } from './area-step.tsx';
import { FailedBuild, RunningBuild } from './build-step.tsx';
import { FilesStep } from './files-step.tsx';
import styles from './new-pack.module.css';

interface NewPackDialogProps {
  readonly model: NewPackModel;
  readonly state: NewPackState;
  readonly now: () => number;
  /** Opens the finished pack on the map. */
  readonly onOpenPack: (item: ItemId) => void;
}

const STEPS = ['files', 'area', 'build'] as const;

/** Where the planner is: the three steps with their numbers. */
function Steps({ step }: { readonly step: NewPackState['step'] }) {
  const { t } = useTranslation('new-pack');
  const names = { files: t('steps.files'), area: t('steps.area'), build: t('steps.build') };
  const at = STEPS.indexOf(step);
  return (
    <ol className={styles['stepper']} aria-label={t('steps.label')}>
      {STEPS.map((name, i) => (
        <li
          key={name}
          data-state={i < at ? 'done' : i === at ? 'now' : 'waiting'}
          {...(i === at ? { 'aria-current': 'step' } : {})}
          {...(i < at ? { 'aria-label': t('steps.done', { step: names[name] }) } : {})}
        >
          <span className={styles['number']} aria-hidden="true">
            {i < at ? null : i + 1}
          </span>
          {names[name]}
        </li>
      ))}
    </ol>
  );
}

/** The dialog "New pack from files". */
export function NewPackDialog({ model, state, now, onOpenPack }: NewPackDialogProps) {
  const { t } = useTranslation('new-pack');
  const [isAtSources, setAtSources] = useState(false);
  const { step, build, files, root, name } = state;
  const lead = (text: string): ReactNode => <span className={styles['lead']}>{text}</span>;
  const folderButton = (
    <Button
      variant="ghost"
      onPress={() => {
        void model.chooseFolder();
      }}
    >
      {t('area.folder')}
    </Button>
  );

  let content: ReactNode = null;
  let footer: ReactNode = null;
  if (step === 'files') {
    const used = usableOf(files).length;
    const isReady = heightsOf(files).length > 0;
    const count = files.length;
    content = <FilesStep model={model} state={state} />;
    footer = (
      <>
        {lead(count > 0 && !isReady ? t('files.needHeights') : '')}
        {lead(isReady ? t('files.count', { used, count }) : '')}
        <Button
          onPress={() => {
            void model.discard();
          }}
        >
          {t('files.cancel')}
        </Button>
        <Button
          variant="primary"
          isDisabled={!isReady || state.reading !== null}
          onPress={() => {
            setAtSources(false);
            model.toArea();
          }}
        >
          {t('files.next')}
        </Button>
      </>
    );
  } else if (step === 'area' && isAtSources) {
    content = <Sources model={model} state={state} />;
    footer = (
      <Button
        variant="primary"
        onPress={() => {
          setAtSources(false);
        }}
      >
        {t('sources.done')}
      </Button>
    );
  } else if (step === 'area') {
    content = (
      <AreaStep
        model={model}
        state={state}
        onSources={() => {
          setAtSources(true);
        }}
      />
    );
    footer = (
      <>
        {lead(root === null ? t('area.savedOwn') : t('area.saved', { folder: root.label }))}
        {folderButton}
        <Button onPress={model.back}>{t('area.back')}</Button>
        <Button
          variant="primary"
          isDisabled={!canBuild(state)}
          onPress={() => {
            void model.build();
          }}
        >
          {t('area.build')}
        </Button>
      </>
    );
  } else if (build?.kind === 'running') {
    const seconds = state.estimate?.size?.seconds ?? 0;
    content = <RunningBuild build={build} name={name} seconds={seconds} now={now} />;
    footer = (
      <>
        <Button
          onPress={() => {
            void model.stop();
          }}
        >
          {t('build.stop')}
        </Button>
        <Button onPress={model.hide}>{t('build.close')}</Button>
      </>
    );
  } else if (build?.kind === 'built') {
    const { item } = build;
    content = (
      <div role="status">
        <h3 className={styles['title']}>{t('built.title', { name })}</h3>
        <p className={styles['text']}>{t('built.text')}</p>
      </div>
    );
    footer = (
      <>
        <Button onPress={model.hide}>{t('build.close')}</Button>
        <Button
          variant="primary"
          onPress={() => {
            model.hide();
            onOpenPack(item);
          }}
        >
          {t('built.open')}
        </Button>
      </>
    );
  } else if (build?.kind === 'failed') {
    content = <FailedBuild build={build} state={state} />;
    footer = (
      <>
        <Button onPress={model.back}>{t('failed.back')}</Button>
        {folderButton}
        <Button
          variant="primary"
          onPress={() => {
            void model.build();
          }}
        >
          {t('failed.retry')}
        </Button>
      </>
    );
  }

  return (
    <Dialog
      isOpen={state.isOpen}
      onOpenChange={(isOpen) => {
        if (!isOpen) model.hide();
      }}
      size={step === 'build' ? 'wide' : 'large'}
      title={t('title')}
      closeLabel={t('close')}
      footer={footer}
    >
      <Steps step={step} />
      {content}
    </Dialog>
  );
}
