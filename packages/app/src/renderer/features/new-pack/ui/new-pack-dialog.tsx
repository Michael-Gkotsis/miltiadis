import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { ItemId } from '@miltiadis/domain';
import { GuideLink } from '@/shared/guide-door/index.ts';
import { Button, Dialog } from '@/shared/ui/index.ts';
import { askingOf, heightsOf, landOf, rolesOf, usableOf } from '../model/files.ts';
import type { Box } from '../model/area.ts';
import {
  canBuild,
  canGoOn,
  costOf,
  cutOf,
  isUnfinished,
  type NewPackModel,
  type NewPackState,
} from '../model/new-pack.ts';
import { AreaStep, Sources } from './area-step.tsx';
import { BuiltArea, BuiltPack, FailedBuild, RunningBuild } from './build-step.tsx';
import { BegunAreas } from './begun-areas.tsx';
import { FilesStep } from './files-step.tsx';
import { Steps } from './steps.tsx';
import styles from './new-pack.module.css';
import { useWords } from './words.ts';

const STEP_ORDER = ['files', 'area', 'build'] as const;

interface NewPackDialogProps {
  readonly model: NewPackModel;
  readonly state: NewPackState;
  readonly now: () => number;
  /** Opens the finished pack on the map. */
  readonly onOpenPack: (item: ItemId) => void;
  /** Opens the finished packs of a large area as one map. */
  readonly onOpenArea: (items: readonly ItemId[], area: Box) => void;
}

/** The dialog "New pack from files". */
export function NewPackDialog({ model, state, now, onOpenPack, onOpenArea }: NewPackDialogProps) {
  const { t } = useTranslation('new-pack');
  const { t: guide } = useTranslation('guide');
  const [isAtSources, setAtSources] = useState(false);
  const { bytes } = useWords();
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
  if (state.wantedCopy !== null) {
    content = (
      <div role="status" className={styles['column']}>
        <h3 className={styles['title']}>{t('unfinished.title')}</h3>
        <p className={styles['text']}>{t('unfinished.text')}</p>
      </div>
    );
    footer = (
      <>
        <Button
          onPress={() => {
            void model.decideCopy(true);
          }}
        >
          {t('unfinished.copy')}
        </Button>
        <Button
          variant="primary"
          onPress={() => {
            void model.decideCopy(false);
          }}
        >
          {t('unfinished.goOn')}
        </Button>
      </>
    );
  } else if (step === 'files') {
    const used = usableOf(files).length;
    const isReady = canGoOn(state);
    const count = files.length;
    const asking = askingOf(files).length;
    const hasHeights = heightsOf(landOf(files, state.roles)).length > 0;
    const roles = { shown: rolesOf(files, state.roles), onRole: model.setRole };
    content = (
      <>
        {count === 0 && <BegunAreas model={model} areas={state.begun} />}
        <FilesStep model={model} state={state} roles={roles} />
      </>
    );
    footer = (
      <>
        {lead(
          asking > 0
            ? t('files.needAnswer', { asking, count })
            : count > 0 && !hasHeights
              ? t('files.needHeights')
              : '',
        )}
        {lead(asking === 0 && hasHeights ? t('files.count', { used, count }) : '')}
        <Button
          onPress={() => {
            void model.discard();
          }}
        >
          {t('files.cancel')}
        </Button>
        <Button
          variant="primary"
          isDisabled={!isReady}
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
    const packs = cutOf(state)?.frames.length ?? 1;
    const saved = root === null ? t('area.savedOwn') : t('area.saved', { folder: root.label });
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
        {lead(packs > 1 ? `${saved}. ${t('area.packs.later')}` : saved)}
        {folderButton}
        <Button onPress={model.back}>{t('area.back')}</Button>
        <Button
          variant="primary"
          isDisabled={!canBuild(state)}
          onPress={() => {
            void model.build();
          }}
        >
          {packs > 1 ? t('area.packs.build', { count: packs }) : t('area.build')}
        </Button>
      </>
    );
  } else if (build?.kind === 'running') {
    const seconds = costOf(state)?.seconds ?? 0;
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
    const { item, compared } = build;
    content = <BuiltPack name={name} compared={compared} />;
    footer = (
      <>
        {lead(bytes(compared.bytes))}
        {state.quality === 'exact' ? (
          <Button
            onPress={() => {
              model.toSmaller(t('built.smallerName', { name }).slice(0, 100));
            }}
          >
            {t('built.smaller')}
          </Button>
        ) : (
          <Button onPress={model.hide}>{t('build.close')}</Button>
        )}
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
  } else if (build?.kind === 'area') {
    const { area } = build;
    const ground = state.area;
    content = <BuiltArea name={name} area={area} />;
    footer = (
      <>
        {lead(bytes(area.bytes))}
        {isUnfinished(area) ? (
          <Button
            onPress={() => {
              void model.build();
            }}
          >
            {t('builtArea.retry')}
          </Button>
        ) : (
          <Button onPress={model.hide}>{t('build.close')}</Button>
        )}
        <Button
          variant="primary"
          isDisabled={area.items.length === 0 || ground === null}
          onPress={() => {
            model.hide();
            if (ground !== null) onOpenArea(area.items, ground);
          }}
        >
          {t('builtArea.open')}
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
        at={
          build?.kind === 'built' || build?.kind === 'area'
            ? STEP_ORDER.length
            : STEP_ORDER.indexOf(step)
        }
      />
      {content}
    </Dialog>
  );
}
