import type { PackSummary } from '@miltiadis/domain';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  PackCard,
  sizeInUnits,
  usePackState,
  type PackRelation,
  type PackState,
} from '@/entities/terrain-pack/index.ts';
import type { IpcError, UnpackProgress } from '@/shared/api/index.ts';
import { foldText, formatMeasure } from '@/shared/lib/index.ts';
import {
  Button,
  Callout,
  Dialog,
  List,
  ListRow,
  ProgressBar,
  TextField,
} from '@/shared/ui/index.ts';
import type { LibraryProblem, OpenPackModel, OpenPackState } from '../model/open-pack.ts';
import styles from './open-pack.module.css';

interface OpenPackDialogProps {
  readonly model: OpenPackModel;
  readonly state: OpenPackState;
  readonly pack: PackState;
}

/** Why main refused the pack, in words. */
function useRefusal(code: IpcError['code'], hasPack: boolean): string {
  const { t } = useTranslation('errors');
  switch (code) {
    case 'pack.missing':
      return t('pack.missing');
    case 'pack.invalid':
      // A second folder with the content of the open pack is refused with this code too.
      return hasPack ? t('pack.invalidWhileOpen') : t('pack.invalid');
    case 'pack.newer-schema':
      return t('pack.newerSchema');
    case 'pack.overview':
      return t('pack.overview');
    case 'pack.file-missing':
      return t('pack.fileMissing');
    case 'pack.size-mismatch':
      return t('pack.sizeMismatch');
    case 'pack.not-pmtiles':
      return t('pack.notPmtiles');
    // Said by the dialog itself, with the name of the pack.
    case 'pack.not-deleted':
    case 'zip.damaged':
      return t('zip.damaged');
    case 'zip.unsafe':
      return t('zip.unsafe');
    case 'zip.no-pack':
      return t('zip.noPack');
    case 'zip.several-packs':
      return t('zip.severalPacks');
    case 'zip.no-space':
      return t('zip.noSpace');
    // A call that failed: main has no more to say of it than the log does.
    case 'ipc.bad-request':
    case 'ipc.bad-sender':
    case 'ipc.handler-failed':
    case 'user.cancelled':
    // Only the projects give these.
    case 'project.missing':
    case 'project.invalid':
    case 'project.newer-schema':
    case 'project.no-space':
    case 'project.not-saved':
    // Only making a pack gives these.
    case 'new-pack.tools-missing':
    case 'new-pack.files-missing':
    case 'new-pack.failed':
    // Only printing gives these.
    case 'print.no-job':
    case 'print.busy':
    case 'print.no-printer':
    case 'print.failed':
      return t('pack.other');
  }
}

function Refusal({
  code,
  hasPack,
}: {
  readonly code: IpcError['code'];
  readonly hasPack: boolean;
}) {
  const { t } = useTranslation('errors');
  const text = useRefusal(code, hasPack);
  return (
    <Callout tone="danger" role="alert" title={t('pack.title')}>
      {text}
    </Callout>
  );
}

function useProblemText(code: LibraryProblem['code']): string {
  const { t } = useTranslation('open-pack');
  switch (code) {
    case 'parse':
      return t('problem.parse');
    case 'schema':
      return t('problem.schema');
    case 'hash_mismatch':
      return t('problem.mismatch');
    case 'io':
      return t('problem.io');
  }
}

function ProblemRow({
  place,
  code,
}: {
  readonly place: string;
  readonly code: LibraryProblem['code'];
}) {
  return <ListRow label={place} detail={useProblemText(code)} />;
}

/** How a row stands to the pack on the map. */
function relationOf(row: PackSummary, { pack }: PackState): PackRelation {
  if (row.isOverview) return 'overview';
  if (pack === null) return null;
  if (row.item === pack.item) return 'open';
  return row.contentHash === pack.manifest.contentHash ? 'copy' : null;
}

interface OpenButtonProps extends OpenPackDialogProps {
  readonly row: PackSummary;
  /** The accessible name, which says which pack. */
  readonly label: string;
}

function OpenButton({ row, label, model, state, pack }: OpenButtonProps) {
  const { t } = useTranslation('open-pack');
  const isOpening = state.opening === row.item;
  return (
    <Button
      label={isOpening ? t('actions.openingNamed', { name: row.name }) : label}
      isDisabled={
        pack.status === 'opening' || row.status !== 'ok' || relationOf(row, pack) !== null
      }
      onPress={() => {
        void model.open(row.item);
      }}
    >
      {isOpening ? t('actions.opening') : t('actions.open')}
    </Button>
  );
}

function RecentRow(props: OpenPackDialogProps & { readonly row: PackSummary }) {
  const { row, pack } = props;
  const { t } = useTranslation('open-pack');
  const word = usePackState(row.status, relationOf(row, pack));
  return (
    <ListRow label={row.name} {...(word === null ? {} : { detail: word })}>
      <OpenButton {...props} label={t('actions.openRecentNamed', { name: row.name })} />
    </ListRow>
  );
}

/**
 * Brings a message into view as it appears: the person may have scrolled far down to the row they
 * pressed, and the message stands at the top.
 */
const reveal = (message: HTMLDivElement | null): void => {
  message?.scrollIntoView({ block: 'nearest' });
};

/** What came of the last thing that was asked. */
function Messages({ state, pack }: Pick<OpenPackDialogProps, 'state' | 'pack'>) {
  const { t } = useTranslation('open-pack');
  const { note } = state;
  return (
    <>
      {pack.failure !== null && (
        <div ref={reveal}>
          <Refusal code={pack.failure} hasPack={pack.pack !== null} />
        </div>
      )}
      {note?.kind === 'last-pack-missing' && (
        <Callout tone="info" role="status">
          {t('note.lastMissing')}
        </Callout>
      )}
      {note?.kind === 'folder-added' && (
        <div ref={reveal}>
          <p role="status" className={styles['muted']}>
            {t('note.folderAdded', { folder: note.folder })}
          </p>
        </div>
      )}
      {(note?.kind === 'deleted' || note?.kind === 'forgotten') && (
        <div ref={reveal}>
          <p role="status" className={styles['muted']}>
            {note.kind === 'deleted'
              ? t('note.deleted', { name: note.name })
              : t('note.forgotten', { name: note.name })}
          </p>
        </div>
      )}
      {note?.kind === 'delete-failed' && (
        <div ref={reveal}>
          <Callout tone="danger" role="alert" title={t('note.deleteFailed', { name: note.name })}>
            {t('note.deleteFailedWhy')}
          </Callout>
        </div>
      )}
      {note?.kind === 'folder-failed' && (
        <div ref={reveal}>
          <Callout tone="danger" role="alert">
            {t('note.folderFailed')}
          </Callout>
        </div>
      )}
    </>
  );
}

/** The recently opened packs, every pack of the library and what could not be read. */
function Library(props: OpenPackDialogProps) {
  const { model, state, pack } = props;
  const { t } = useTranslation('open-pack');
  const { library } = state;
  const [query, setQuery] = useState('');
  if (library.kind === 'loading') {
    return (
      <p role="status" className={styles['muted']}>
        {t('loading')}
      </p>
    );
  }
  if (library.kind === 'failed') {
    const retry = (): void => {
      void model.reload();
    };
    return (
      <Callout tone="danger" role="alert" actions={[{ label: t('retry'), onPress: retry }]}>
        {t('libraryFailed')}
      </Callout>
    );
  }
  const { packs } = library;
  const wanted = foldText(query.trim());
  // Every word that was typed must be in the name: "athens test" finds "Test: Athens".
  const isFound = ({ name }: PackSummary): boolean => {
    const folded = foldText(name);
    return wanted.split(/\s+/).every((word) => folded.includes(word));
  };
  const isSearching = wanted !== '';
  const found = isSearching ? packs.filter(isFound) : packs;
  const recent = isSearching ? [] : library.recent;
  const problems = isSearching ? [] : library.problems;
  return (
    <>
      {packs.length > 0 && (
        <div className={styles['search']}>
          <TextField
            label={t('search.label')}
            placeholder={t('search.placeholder')}
            value={query}
            onChange={setQuery}
          />
          <p role="status" className={styles['muted']}>
            {isSearching
              ? t('search.found', { found: found.length, count: packs.length })
              : t('search.count', { count: packs.length })}
          </p>
        </div>
      )}
      {packs.length === 0 && <p className={styles['muted']}>{t('empty')}</p>}
      {recent.length > 0 && (
        <section className={styles['section']}>
          <h3 className={styles['heading']}>{t('recent')}</h3>
          <div className={styles['rows']}>
            <List label={t('recent')}>
              {recent.map((row) => (
                <RecentRow key={row.item} {...props} row={row} />
              ))}
            </List>
          </div>
        </section>
      )}
      {found.length === 0 && isSearching && <p className={styles['muted']}>{t('search.none')}</p>}
      {found.length > 0 && (
        <section className={styles['section']}>
          <h3 className={styles['heading']}>{t('all')}</h3>
          <ul className={styles['cards']} aria-label={t('all')}>
            {found.map((row) => (
              <li key={row.item}>
                <PackCard
                  pack={row}
                  relation={relationOf(row, pack)}
                  action={
                    <>
                      <Button
                        variant="ghost"
                        label={t('actions.deleteNamed', { name: row.name })}
                        isDisabled={pack.status === 'opening'}
                        onPress={() => {
                          model.askDelete(row);
                        }}
                      >
                        {t('actions.delete')}
                      </Button>
                      <OpenButton
                        {...props}
                        row={row}
                        label={t('actions.openNamed', { name: row.name })}
                      />
                    </>
                  }
                />
              </li>
            ))}
          </ul>
        </section>
      )}
      {problems.length > 0 && (
        <section className={styles['section']}>
          <h3 className={styles['heading']}>{t('problems')}</h3>
          <div className={styles['rows']}>
            <List label={t('problems')}>
              {problems.map(({ key, place, code }) => (
                <ProblemRow key={key} place={place} code={code} />
              ))}
            </List>
          </div>
        </section>
      )}
    </>
  );
}

const megabytes = (bytes: number): number => Math.round(bytes / 1e6);

/** The dialog while a zip is unpacked. It may be closed: the unpacking goes on. */
function UnpackDialog({
  model,
  isOpen,
  progress,
}: {
  readonly model: OpenPackModel;
  readonly isOpen: boolean;
  readonly progress: UnpackProgress;
}) {
  const { t } = useTranslation('open-pack');
  const { file, doneBytes, totalBytes } = progress;
  return (
    <Dialog
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) model.hide();
      }}
      title={t('title')}
      closeLabel={t('close')}
      footer={
        <>
          <span className={`${styles['muted'] ?? ''} ${styles['lead'] ?? ''}`}>
            {t('zip.place')}
          </span>
          <Button onPress={model.cancelUnpack}>{t('zip.cancel')}</Button>
        </>
      }
    >
      <h3 className={styles['unpacking']}>{t('zip.title', { file })}</h3>
      <ProgressBar
        label={t('zip.title', { file })}
        value={totalBytes === 0 ? 0 : (100 * doneBytes) / totalBytes}
        valueText={t('zip.progress', { done: megabytes(doneBytes), total: megabytes(totalBytes) })}
      />
      <p className={styles['muted']}>{t('zip.once')}</p>
    </Dialog>
  );
}

/** Asks once before a pack is deleted, and says what becomes of its files. */
function DeleteDialog({ model, state, pack }: OpenPackDialogProps) {
  const { t, i18n } = useTranslation('open-pack');
  const { t: tPack } = useTranslation('terrain-pack');
  const { deletion } = state;
  if (deletion === null) return null;
  const { row, isUnderWay } = deletion;
  const size = sizeInUnits(row.bytes);
  const amount = tPack('size', {
    value: formatMeasure(i18n.language, size.value, 1),
    unit: size.unit,
  });
  return (
    <Dialog
      isOpen
      onOpenChange={model.keepPack}
      title={t('delete.title', { name: row.name })}
      closeLabel={t('close')}
      footer={
        <>
          <Button isDisabled={isUnderWay} onPress={model.keepPack}>
            {t('delete.keep')}
          </Button>
          <Button
            variant="danger"
            isDisabled={isUnderWay}
            onPress={() => {
              void model.deletePack();
            }}
          >
            {isUnderWay ? t('delete.underWay') : t('delete.confirm')}
          </Button>
        </>
      }
    >
      <p className={styles['say']}>
        {row.status === 'missing' ? t('delete.gone') : t('delete.toBin', { size: amount })}
      </p>
      {relationOf(row, pack) === 'open' && <p className={styles['say']}>{t('delete.open')}</p>}
    </Dialog>
  );
}

/** The "Open terrain pack" dialog. */
export function OpenPackDialog(props: OpenPackDialogProps & { readonly onNewPack: () => void }) {
  const { model, state, pack, onNewPack } = props;
  const { t } = useTranslation('open-pack');
  if (state.unpacking !== null) {
    return <UnpackDialog model={model} isOpen={state.isOpen} progress={state.unpacking} />;
  }
  const isBusy = pack.status === 'opening';
  return (
    <Dialog
      isOpen={state.isOpen}
      onOpenChange={(isOpen) => {
        if (!isOpen) model.hide();
      }}
      size="large"
      title={t('title')}
      closeLabel={t('close')}
      footer={
        <>
          <span className={styles['lead']}>
            <Button
              variant="primary"
              onPress={() => {
                model.hide();
                onNewPack();
              }}
            >
              {t('newPack')}
            </Button>
          </span>
          <Button
            isDisabled={isBusy}
            onPress={() => {
              void model.addFolder();
            }}
          >
            {t('actions.addLibrary')}
          </Button>
          <Button
            isDisabled={isBusy}
            onPress={() => {
              void model.openFolder();
            }}
          >
            {t('actions.openFolder')}
          </Button>
          <Button
            isDisabled={isBusy}
            onPress={() => {
              void model.openZip();
            }}
          >
            {t('actions.openZip')}
          </Button>
        </>
      }
    >
      <Messages state={state} pack={pack} />
      <p className={styles['drop']}>
        {t('drop')}
        <br />
        <span className={styles['muted']}>{t('dropFiles')}</span>
      </p>
      <Library model={model} state={state} pack={pack} />
      <DeleteDialog model={model} state={state} pack={pack} />
    </Dialog>
  );
}
