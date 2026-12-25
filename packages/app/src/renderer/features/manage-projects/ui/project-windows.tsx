import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { TITLE } from '@/entities/map-project/index.ts';
import type { ProjectVersionRow } from '@/shared/api/index.ts';
import { Button, Dialog, TextField } from '@/shared/ui/index.ts';
import type { ProjectWindows as Windows } from '../model/project-windows.ts';
import styles from './manage-projects.module.css';
import { ProjectsDialog } from './projects-dialog.tsx';
import { Refusal } from './refusal.tsx';
import { useWords } from './use-words.ts';

interface WindowProps {
  readonly windows: Windows;
}

interface AskProps extends WindowProps {
  readonly title: string;
  readonly children: ReactNode;
  /** The buttons after "Cancel", the one that does it last. */
  readonly actions: ReactNode;
  /** By default the window closes. */
  readonly onCancel?: () => void;
}

/** A question about one step, with the reason when the step was refused. */
function Ask({ windows, title, children, actions, onCancel = windows.hide }: AskProps) {
  const { t } = useWords();
  const { refusal, isBusy } = useSyncExternalStore(windows.store.subscribe, windows.store.getState);
  return (
    <Dialog
      isOpen
      onOpenChange={onCancel}
      title={title}
      closeLabel={t('close')}
      footer={
        <>
          <Button isDisabled={isBusy} onPress={onCancel}>
            {t('cancel')}
          </Button>
          {actions}
        </>
      }
    >
      <Refusal code={refusal} />
      {children}
    </Dialog>
  );
}

function Details({ windows }: WindowProps) {
  const { t } = useWords();
  const [title, setTitle] = useState(() => windows.project.document.get(TITLE));
  const apply = (): void => {
    windows.setTitle(title);
  };
  return (
    <Ask
      windows={windows}
      title={t('details.title')}
      actions={
        <Button variant="primary" onPress={apply}>
          {t('details.apply')}
        </Button>
      }
    >
      <form
        className={styles['form']}
        onSubmit={(event) => {
          event.preventDefault();
          apply();
        }}
      >
        <TextField
          autoFocus
          label={t('details.name')}
          value={title.name}
          onChange={(name) => {
            setTitle({ ...title, name: name.slice(0, 200) });
          }}
        />
        <TextField
          label={t('details.marking')}
          description={t('details.markingHelp')}
          value={title.marking}
          onChange={(marking) => {
            setTitle({ ...title, marking: marking.slice(0, 200) });
          }}
        />
        {/* Enter in a field sends a form with two fields only when it has a button of its own. */}
        <button type="submit" hidden />
      </form>
    </Ask>
  );
}

function NameVersion({
  windows,
  version,
}: WindowProps & { readonly version: ProjectVersionRow | null }) {
  const { t } = useWords();
  const [name, setName] = useState(version?.name ?? '');
  const apply = (): void => {
    if (name.trim() === '') return;
    void (version === null ? windows.keepVersion(name) : windows.renameVersion(version.n, name));
  };
  return (
    <Ask
      windows={windows}
      title={version === null ? t('nameVersion.now') : t('nameVersion.other')}
      actions={
        <Button variant="primary" isDisabled={name.trim() === ''} onPress={apply}>
          {t('nameVersion.apply')}
        </Button>
      }
    >
      <form
        className={styles['form']}
        onSubmit={(event) => {
          event.preventDefault();
          apply();
        }}
      >
        <TextField
          autoFocus
          label={t('nameVersion.name')}
          description={t('nameVersion.text')}
          value={name}
          onChange={(text) => {
            setName(text.slice(0, 200));
          }}
        />
      </form>
    </Ask>
  );
}

/** The window that is open over the workspace, if one is. */
export function ProjectWindows({ windows }: WindowProps) {
  const { t, when, nameOf } = useWords();
  const { window, isBusy } = useSyncExternalStore(windows.store.subscribe, windows.store.getState);
  const { file } = useSyncExternalStore(
    windows.project.store.subscribe,
    windows.project.store.getState,
  );
  switch (window?.kind) {
    case undefined:
      return null;
    case 'projects':
      return <ProjectsDialog windows={windows} />;
    case 'details':
      return <Details windows={windows} />;
    case 'name-version':
      return <NameVersion windows={windows} version={window.version} />;
    case 'remove-project': {
      const { uid, about } = window.row;
      return (
        <Ask
          windows={windows}
          title={t('removeProject.title', { name: nameOf(about?.name ?? '') })}
          onCancel={() => {
            windows.show({ kind: 'projects' });
          }}
          actions={
            <Button variant="danger" isDisabled={isBusy} onPress={() => void windows.remove(uid)}>
              {t('removeProject.confirm')}
            </Button>
          }
        >
          <p className={styles['say']}>{t('removeProject.text')}</p>
          <p className={styles['say']}>{t('removeProject.file')}</p>
        </Ask>
      );
    }
    case 'remove-version': {
      const { n, name, savedAtMs } = window.version;
      return (
        <Ask
          windows={windows}
          title={t('removeVersion.title', { name: name ?? when(savedAtMs) })}
          actions={
            <Button
              variant="danger"
              isDisabled={isBusy}
              onPress={() => void windows.removeVersion(n)}
            >
              {t('removeVersion.confirm')}
            </Button>
          }
        >
          <p className={styles['say']}>{t('removeVersion.text')}</p>
        </Ask>
      );
    }
    case 'foreign-file':
      return (
        <Ask
          windows={windows}
          title={t('foreignFile.title')}
          actions={
            <>
              <Button
                variant="danger"
                isDisabled={isBusy}
                onPress={() => void windows.saveFile(false, true)}
              >
                {t('foreignFile.replace')}
              </Button>
              <Button
                variant="primary"
                isDisabled={isBusy}
                onPress={() => void windows.saveFile(true)}
              >
                {t('foreignFile.elsewhere')}
              </Button>
            </>
          }
        >
          <p className={styles['say']}>{t('foreignFile.text', { file: file?.name ?? '' })}</p>
        </Ask>
      );
    case 'not-saved':
      return (
        <Ask
          windows={windows}
          title={t('notSaved.title')}
          actions={
            <Button variant="danger" onPress={windows.closeAnyway}>
              {t('notSaved.close')}
            </Button>
          }
        >
          {null}
        </Ask>
      );
  }
}
