import type { PackSummary } from '@miltiadis/domain';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  PackCard,
  usePackState,
  type PackRelation,
  type PackState,
} from '@/entities/terrain-pack/index.ts';
import type { IpcError } from '@/shared/api/index.ts';
import { foldText } from '@/shared/lib/index.ts';
import { Button, Callout, Dialog, List, ListRow, TextField } from '@/shared/ui/index.ts';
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
    case 'pack.file-missing':
      return t('pack.fileMissing');
    case 'pack.size-mismatch':
      return t('pack.sizeMismatch');
    case 'pack.not-pmtiles':
      return t('pack.notPmtiles');
    // A call that failed: main has no more to say of it than the log does.
    case 'ipc.bad-request':
    case 'ipc.bad-sender':
    case 'ipc.handler-failed':
    case 'user.cancelled':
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
                    <OpenButton
                      {...props}
                      row={row}
                      label={t('actions.openNamed', { name: row.name })}
                    />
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

/** The "Open terrain pack" dialog. */
export function OpenPackDialog(props: OpenPackDialogProps) {
  const { model, state, pack } = props;
  const { t } = useTranslation('open-pack');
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
        </>
      }
    >
      <Messages state={state} pack={pack} />
      <Library {...props} />
    </Dialog>
  );
}
