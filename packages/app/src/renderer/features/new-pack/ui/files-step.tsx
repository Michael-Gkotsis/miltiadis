import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import type { NewPackFile } from '@/shared/api/index.ts';
import { GuideLink } from '@/shared/guide-door/index.ts';
import { Button, Callout, CLOSE_GLYPH, IconButton } from '@/shared/ui/index.ts';
import type { FilesModel, FilesState } from '../model/files.ts';
import styles from './new-pack.module.css';
import { useWords } from './words.ts';

type Unusable = Extract<NewPackFile, { kind: 'unusable' }>;
type Features = Extract<NewPackFile, { kind: 'features' }>;

function useReason(reason: Unusable['reason']): string {
  const { t } = useTranslation('new-pack');
  switch (reason) {
    case 'unreadable':
      return t('reason.unreadable');
    case 'no-position':
      return t('reason.noPosition');
    case 'unknown-features':
      return t('reason.unknownFeatures');
    case 'empty':
      return t('reason.empty');
    case 'finished-pack':
      return t('reason.finishedPack');
  }
}

function UnusableDetail({ file }: { readonly file: Unusable }) {
  return useReason(file.reason);
}

function FeaturesDetail({ file }: { readonly file: Features }) {
  const { t } = useTranslation('new-pack');
  const words: Readonly<Record<Features['holds'][number], string>> = {
    road: t('holds.road'),
    water: t('holds.water'),
    waterway: t('holds.waterway'),
    building: t('holds.building'),
    landcover: t('holds.landcover'),
    place: t('holds.place'),
  };
  const holds = file.holds.map((kind) => words[kind]).join(', ');
  return file.isOpenStreetMap ? t('detail.osm', { holds }) : holds;
}

/** What a file is, in one line. */
function Detail({ file }: { readonly file: NewPackFile }) {
  const { t } = useTranslation('new-pack');
  const { cell, whole } = useWords();
  switch (file.kind) {
    case 'unusable':
      return <UnusableDetail file={file} />;
    case 'features':
      return <FeaturesDetail file={file} />;
    case 'picture':
      return t('detail.picture', { crs: file.crs, cell: cell(file.cellMm) });
    case 'heights':
      return t('detail.heights', {
        crs: file.crs,
        cell: cell(file.cellMm),
        min: whole(file.minM),
        max: whole(file.maxM),
      });
  }
}

interface GroupProps {
  readonly title: string;
  /** False for files that this dialog has no use for. */
  readonly isUsed: boolean;
  readonly files: readonly NewPackFile[];
  readonly onRemove: (id: number) => void;
}

/** The files of one kind; nothing while there is none. */
function Group({ title, isUsed, files, onRemove }: GroupProps) {
  const { t } = useTranslation('new-pack');
  const { t: guide } = useTranslation('guide');
  const titleId = useId();
  if (files.length === 0) return null;
  return (
    <section>
      <h3 id={titleId} className={styles['heading']}>
        {title}
      </h3>
      <ul className={styles['files']} aria-labelledby={titleId}>
        {files.map((file) => (
          <li key={file.id} className={styles['file']}>
            <div className={styles['fileText']}>
              <span className={styles['fileName']}>{file.name}</span>
              <span className={styles['muted']}>
                <Detail file={file} />
              </span>
            </div>
            {file.kind === 'unusable' ? (
              <GuideLink
                to="refusedFile"
                label={guide('links.refusedLabel', { name: file.name })}
                isInWindow
              >
                {guide('links.refused')}
              </GuideLink>
            ) : !isUsed ? (
              <span className={styles['leftOut']}>{t('files.leftOut')}</span>
            ) : (
              <span className={styles['used']}>{t('files.used')}</span>
            )}
            <IconButton
              label={t('files.remove', { name: file.name })}
              icon={CLOSE_GLYPH}
              onPress={() => {
                onRemove(file.id);
              }}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The step with the files, and what the application makes of each. */
export function FilesStep({
  model,
  state,
  isHeightsOnly = false,
}: {
  readonly model: FilesModel;
  readonly state: FilesState;
  /** The dialog takes heights and leaves everything else out. */
  readonly isHeightsOnly?: boolean;
}) {
  const { t } = useTranslation('new-pack');
  const { t: guide } = useTranslation('guide');
  const { files, reading, readFailure } = state;
  const of = (kind: NewPackFile['kind']): NewPackFile[] =>
    files.filter((file) => file.kind === kind);
  return (
    <>
      <div className={styles['drop']}>
        <div>
          <p className={styles['text']}>
            {isHeightsOnly ? t('files.dropHeights') : t('files.drop')}
          </p>
          <p className={styles['muted']}>{t('files.stays')}</p>
        </div>
        <Button
          isDisabled={reading !== null}
          onPress={() => {
            void model.chooseFiles();
          }}
        >
          {t('files.choose')}
        </Button>
      </div>
      <div>
        <GuideLink to="packFiles" isInWindow>
          {guide('links.files')}
        </GuideLink>
      </div>
      <p role="status" className={styles['muted']}>
        {reading !== null &&
          (reading.total === 0
            ? t('files.reading')
            : t('files.readingOf', {
                done: Math.min(reading.total, reading.done + 1),
                total: reading.total,
              }))}
      </p>
      {readFailure !== null && (
        <Callout tone="danger" role="alert">
          {readFailure === 'tools-missing'
            ? t('readFailure.toolsMissing')
            : t('readFailure.failed')}
        </Callout>
      )}
      <Group title={t('files.heights')} isUsed files={of('heights')} onRemove={model.remove} />
      <Group
        title={t('files.features')}
        isUsed={!isHeightsOnly}
        files={of('features')}
        onRemove={model.remove}
      />
      <Group
        title={isHeightsOnly ? t('files.pictureOnly') : t('files.picture')}
        isUsed={!isHeightsOnly}
        files={of('picture')}
        onRemove={model.remove}
      />
      <Group
        title={t('files.unusable')}
        isUsed={false}
        files={of('unusable')}
        onRemove={model.remove}
      />
    </>
  );
}
