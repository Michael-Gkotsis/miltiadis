import { useState, useSyncExternalStore } from 'react';
import type { ProjectRow } from '@/shared/api/index.ts';
import { foldText } from '@/shared/lib/index.ts';
import { Button, Callout, Dialog, List, ListRow, TextField } from '@/shared/ui/index.ts';
import type { ProjectWindows } from '../model/project-windows.ts';
import styles from './manage-projects.module.css';
import { Refusal } from './refusal.tsx';
import { useWords } from './use-words.ts';

interface ProjectsDialogProps {
  readonly windows: ProjectWindows;
}

const FILE = (
  <svg className={styles['file']} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M6 3h8l4 4v14H6zM14 3v4h4" />
  </svg>
);

interface Group {
  readonly id: string;
  readonly name: string | null;
  readonly rows: readonly ProjectRow[];
}

/** The projects of each pack together, the pack `first` before the others. */
function groupsOf(rows: readonly ProjectRow[], first: string | undefined): readonly Group[] {
  const groups = new Map<string, Group>();
  for (const row of rows) {
    const pack = row.about?.pack ?? null;
    const id = pack?.id ?? '';
    const group = groups.get(id);
    // The latest project says what the pack is called now.
    groups.set(id, {
      id,
      name: group?.name ?? pack?.name ?? null,
      rows: [...(group?.rows ?? []), row],
    });
  }
  return [...groups.values()].sort((a, b) => Number(b.id === first) - Number(a.id === first));
}

interface GroupsProps extends ProjectsDialogProps {
  readonly rows: readonly ProjectRow[];
  readonly chosen: string | null;
  readonly onChoose: (uid: string) => void;
}

function Groups({ windows, rows, chosen, onChoose }: GroupsProps) {
  const { t, when, held, nameOf } = useWords();
  const { uid: open, pack } = useSyncExternalStore(
    windows.project.store.subscribe,
    windows.project.store.getState,
  );
  return groupsOf(rows, pack?.id).map((group) => {
    const name = group.name ?? t('projects.noPack');
    const count = group.rows.length;
    return (
      <section key={group.id} className={styles['group']}>
        <div className={styles['groupHead']}>
          <h3 className={styles['heading']}>{name}</h3>
          <span className={styles['muted']}>
            {group.id === pack?.id
              ? t('projects.countHere', { count })
              : t('projects.count', { count })}
          </span>
        </div>
        <List label={name}>
          {group.rows.map(({ uid, about, savedAtMs, versions }) => (
            <ListRow
              key={uid}
              mark={FILE}
              label={nameOf(about?.name ?? '')}
              detail={about === null ? t('projects.damaged') : held(about.items, versions)}
              isSelected={uid === chosen}
              onPress={() => {
                onChoose(uid);
              }}
            >
              {uid === open && <span className={styles['chip']}>{t('projects.isOpen')}</span>}
              <span className={styles['time']}>{when(savedAtMs)}</span>
            </ListRow>
          ))}
        </List>
      </section>
    );
  });
}

/** Every project, by map pack, with what can be done with one of them. */
export function ProjectsDialog({ windows }: ProjectsDialogProps) {
  const { show, hide, startNew, open, openFile, duplicate, project } = windows;
  const { t, nameOf } = useWords();
  const { projects, isBusy, refusal } = useSyncExternalStore(
    windows.store.subscribe,
    windows.store.getState,
  );
  const { uid: present } = useSyncExternalStore(project.store.subscribe, project.store.getState);
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState(present);
  const all = Array.isArray(projects) ? (projects as readonly ProjectRow[]) : [];
  const words = foldText(query.trim()).split(/\s+/);
  const rows = all.filter(({ about }) => {
    const text = foldText(`${nameOf(about?.name ?? '')} ${about?.pack?.name ?? ''}`);
    return words.every((word) => text.includes(word));
  });
  const row = rows.find(({ uid }) => uid === chosen);
  return (
    <Dialog
      isOpen
      onOpenChange={hide}
      size="large"
      title={t('projects.title')}
      closeLabel={t('close')}
      footer={
        <>
          <Button isDisabled={isBusy} onPress={() => void startNew()}>
            {t('projects.new')}
          </Button>
          <span className={styles['lead']}>
            <Button isDisabled={isBusy} onPress={() => void openFile()}>
              {t('projects.openFile')}
            </Button>
          </span>
          <Button
            variant="ghost"
            isDisabled={isBusy || row === undefined}
            onPress={() => {
              if (row !== undefined) show({ kind: 'remove-project', row });
            }}
          >
            {t('projects.remove')}
          </Button>
          <Button
            isDisabled={isBusy || row === undefined}
            onPress={() => {
              if (row === undefined) return;
              const name = nameOf(row.about?.name ?? '');
              void duplicate(row.uid, t('projects.copyName', { name }));
            }}
          >
            {t('projects.duplicate')}
          </Button>
          <Button
            variant="primary"
            isDisabled={isBusy || row === undefined || row.uid === present}
            onPress={() => {
              if (row !== undefined) void open(row.uid);
            }}
          >
            {t('projects.open')}
          </Button>
        </>
      }
    >
      <Refusal code={refusal} />
      {projects === null && (
        <p role="status" className={styles['muted']}>
          {t('projects.loading')}
        </p>
      )}
      {projects === 'failed' && (
        <Callout
          tone="danger"
          role="alert"
          actions={[
            {
              label: t('retry'),
              onPress: () => {
                show({ kind: 'projects' });
              },
            },
          ]}
        >
          {t('projects.failed')}
        </Callout>
      )}
      {all.length > 0 && <TextField label={t('projects.find')} value={query} onChange={setQuery} />}
      {Array.isArray(projects) && rows.length === 0 && (
        <p role="status" className={styles['say']}>
          {all.length === 0 ? t('projects.none') : t('projects.noneFound')}
        </p>
      )}
      <Groups windows={windows} rows={rows} chosen={chosen} onChoose={setChosen} />
    </Dialog>
  );
}
