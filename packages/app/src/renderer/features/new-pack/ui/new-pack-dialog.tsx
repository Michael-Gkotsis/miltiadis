import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { ItemId } from '@miltiadis/domain';
import { GuideLink } from '@/shared/guide-door/index.ts';
import { Button, Dialog } from '@/shared/ui/index.ts';
import { heightsOf, usableOf } from '../model/files.ts';
import { canBuild, type NewPackModel, type NewPackState } from '../model/new-pack.ts';
import { AreaStep, Sources } from './area-step.tsx';
import { FailedBuild, RunningBuild } from './build-step.tsx';
import { FilesStep } from './files-step.tsx';
import { Steps } from './steps.tsx';
import styles from './new-pack.module.css';

const STEP_ORDER = ['files', 'area', 'build'] as const;

interface NewPackDialogProps {
  readonly model: NewPackModel;
  readonly state: NewPackState;
  readonly now: () => number;
  /** Opens the finished pack on the map. */
  readonly onOpenPack: (item: ItemId) => void;
}

/** The dialog "New pack from files". */
export function NewPackDialog({ model, state, now, onOpenPack }: NewPackDialogProps) {
  const { t } = useTranslation('new-pack');
  const { t: guide } = useTranslation('guide');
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
      headerLink={
        <GuideLink to="newPack" isInWindow>
          {guide('links.guide')}
        </GuideLink>
      }
      closeLabel={t('close')}
      footer={footer}
    >
      <Steps
        steps={[t('steps.files'), t('steps.area'), t('steps.build')]}
        at={STEP_ORDER.indexOf(step)}
      />
      {content}
    </Dialog>
  );
}
