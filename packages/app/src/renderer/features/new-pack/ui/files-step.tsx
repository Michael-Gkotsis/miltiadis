import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { MAX_FILES, type HeightsRole, type NewPackFile } from '@/shared/api/index.ts';
import { GuideLink } from '@/shared/guide-door/index.ts';
import { Button, Callout, CLOSE_GLYPH, IconButton } from '@/shared/ui/index.ts';
import {
  askingOf,
  usedLayersOf,
  type FilesModel,
  type FilesState,
  type ReadFailure,
} from '../model/files.ts';
import { DrawingLayers } from './drawing-layers.tsx';
import { FileAnswer, hasRole, type Roles } from './file-answer.tsx';
import styles from './new-pack.module.css';
import { useWords } from './words.ts';

type Unusable = Extract<NewPackFile, { kind: 'unusable' }>;
type Features = Extract<NewPackFile, { kind: 'features' }>;
type Heights = Extract<NewPackFile, { kind: 'heights' }>;

function useReason(reason: Unusable['reason']): string {
  const { t } = useTranslation('new-pack');
  switch (reason) {
    case 'unreadable':
      return t('reason.unreadable');
    case 'no-position':
      return t('reason.noPosition');
    case 'no-system':
      return t('reason.noSystem');
    case 'unknown-features':
      return t('reason.unknownFeatures');
    case 'empty':
      return t('reason.empty');
    case 'finished-pack':
      return t('reason.finishedPack');
    case 'one-piece':
      return t('reason.onePiece');
    case 'no-map':
      return t('reason.noMap');
    case 'no-heights':
      return t('reason.noHeights');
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
  const known = file.isOpenStreetMap ? t('detail.osm', { holds }) : holds;
  if (file.leftOut.length === 0) return known;
  return t('detail.layersLeftOut', { holds: known, layers: file.leftOut.join(', ') });
}

function HeightsDetail({
  file,
  role,
}: {
  readonly file: Heights;
  readonly role: HeightsRole | undefined;
}) {
  const { t } = useTranslation('new-pack');
  const { cell, difference, whole } = useWords();
  const { crs, foundErrorMm } = file;
  const known = { crs, cell: cell(file.cellMm), min: whole(file.minM), max: whole(file.maxM) };
  switch (file.from) {
    case 'cells':
      return t(file.isSampled ? 'detail.heightsSampled' : 'detail.heights', known);
    case 'laser':
      return t('detail.laser', known);
    case 'laser-unmarked':
      if (role === 'surface') return t('detail.laser', known);
      return (
        <>
          {t('detail.laser', known)}
          <span className={styles['caution']}>{t('detail.groundEstimated')}</span>
        </>
      );
    case 'lines':
    case 'points': {
      const text = t(file.from === 'lines' ? 'detail.contours' : 'detail.spots', known);
      if (foundErrorMm === null) return text;
      return t('detail.between', { text, error: difference(foundErrorMm), from: file.from });
    }
  }
}

/** Published maps of land cover by their own names, which no language changes. */
const COVER_NAMES: Readonly<Record<Extract<NewPackFile, { kind: 'cover' }>['map'], string>> = {
  worldcover: 'ESA WorldCover',
  'io-lulc': 'Esri Land Cover',
  corine: 'CORINE Land Cover',
  clcplus: 'CLCplus Backbone',
};

/** What a file is, in one line. */
function Detail({
  file,
  role,
}: {
  readonly file: NewPackFile;
  readonly role: HeightsRole | undefined;
}) {
  const { t } = useTranslation('new-pack');
  const { cell } = useWords();
  switch (file.kind) {
    case 'unusable':
      return <UnusableDetail file={file} />;
    case 'features':
      return <FeaturesDetail file={file} />;
    case 'picture':
      return t('detail.picture', { crs: file.crs, cell: cell(file.cellMm) });
    case 'cover':
      return t('detail.cover', {
        ...{ map: COVER_NAMES[file.map], crs: file.crs, cell: cell(file.cellMm) },
      });
    case 'drawing':
      return t('detail.drawing', {
        crs: file.crs,
        used: usedLayersOf(file).length,
        count: file.layers.length,
      });
    case 'heights':
      return <HeightsDetail file={file} role={role} />;
  }
}

const isAsking = (file: NewPackFile): boolean => askingOf([file]).length > 0;

/** Whether the planner can say something of `file`: what it does not say, or something else. */
function hasAnswer(file: NewPackFile, state: FilesState, roles: Roles | undefined): boolean {
  if (isAsking(file) || (state.answers[file.id]?.crs ?? null) !== null) return true;
  if (file.kind === 'heights') {
    return hasRole(file) ? roles !== undefined : file.mayBe.length > 0;
  }
  return file.kind === 'features' && !file.isOpenStreetMap && file.mayBe.length > 0;
}

interface GroupProps {
  readonly title: string;
  /** False for files that this dialog has no use for. */
  readonly isUsed: boolean;
  readonly files: readonly NewPackFile[];
  readonly model: FilesModel;
  readonly state: FilesState;
  readonly roles?: Roles | undefined;
}

/** The files of one kind; nothing while there is none. */
function Group({ title, isUsed, files, model, state, roles }: GroupProps) {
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
              <span className={styles['fileName']}>
                {file.kind === 'unusable' && file.others > 0
                  ? t('files.andOthers', { name: file.name, count: file.others })
                  : file.name}
              </span>
              <span className={styles[isAsking(file) ? 'asking' : 'muted']}>
                <Detail file={file} role={roles?.shown.get(file.id)} />
              </span>
            </div>
            {isUsed && hasAnswer(file, state, roles) ? (
              <FileAnswer model={model} file={file} state={state} roles={roles} />
            ) : file.kind === 'unusable' ? (
              <GuideLink
                to="refusedFile"
                label={guide('links.refusedLabel', { name: file.name })}
                isInWindow
              >
                {guide('links.refused')}
              </GuideLink>
            ) : !isUsed ? (
              <span className={styles['leftOut']}>{t('files.leftOut')}</span>
            ) : file.kind === 'drawing' ? (
              <span />
            ) : (
              <span className={styles['used']}>{t('files.used')}</span>
            )}
            <IconButton
              label={t('files.remove', { name: file.name })}
              words=""
              icon={CLOSE_GLYPH}
              onPress={() => {
                model.remove(file.id);
              }}
            />
            {file.kind === 'drawing' && <DrawingLayers model={model} file={file} state={state} />}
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
  roles,
}: {
  readonly model: FilesModel;
  readonly state: FilesState;
  /** The dialog takes heights and leaves everything else out. */
  readonly isHeightsOnly?: boolean;
  /** Where ground and surface are told apart. */
  readonly roles?: Roles;
}) {
  const { t } = useTranslation('new-pack');
  const { t: guide } = useTranslation('guide');
  const { files, reading, readFailure, isCut } = state;
  const of = (kind: NewPackFile['kind']): NewPackFile[] =>
    files.filter((file) => file.kind === kind && !isAsking(file));
  const failures: Readonly<Record<ReadFailure, string>> = {
    'tools-missing': t('readFailure.toolsMissing'),
    'files-missing': t('readFailure.filesMissing'),
    failed: t('readFailure.failed'),
  };
  const row = { model, state };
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
          {failures[readFailure]}
        </Callout>
      )}
      {isCut && files.length > 0 && (
        <Callout tone="warning" role="alert">
          {t(isHeightsOnly ? 'files.tooManyHeights' : 'files.tooMany', { most: MAX_FILES })}
        </Callout>
      )}
      <Group title={t('files.asking')} isUsed files={askingOf(files)} {...row} />
      <Group title={t('files.heights')} isUsed files={of('heights')} roles={roles} {...row} />
      <Group title={t('files.drawings')} isUsed files={of('drawing')} {...row} />
      <Group title={t('files.features')} isUsed={!isHeightsOnly} files={of('features')} {...row} />
      <Group title={t('files.cover')} isUsed={!isHeightsOnly} files={of('cover')} {...row} />
      <Group
        title={isHeightsOnly ? t('files.pictureOnly') : t('files.picture')}
        isUsed={!isHeightsOnly}
        files={of('picture')}
        {...row}
      />
      <Group title={t('files.unusable')} isUsed={false} files={of('unusable')} {...row} />
    </>
  );
}
