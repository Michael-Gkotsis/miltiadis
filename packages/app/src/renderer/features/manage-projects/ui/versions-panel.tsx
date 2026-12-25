import { useId, useState, useSyncExternalStore } from 'react';
import { TITLE } from '@/entities/map-project/index.ts';
import type { ProjectVersionRow } from '@/shared/api/index.ts';
import { Button, CLOSE_GLYPH, IconButton, List, ListRow } from '@/shared/ui/index.ts';
import type { ProjectWindows } from '../model/project-windows.ts';
import styles from './manage-projects.module.css';
import { useWords } from './use-words.ts';

interface VersionsPanelProps {
  readonly windows: ProjectWindows;
}

/** The versions of the open project at the right of the map; nothing while it is not asked for. */
export function VersionsPanel({ windows }: VersionsPanelProps) {
  const { isVersionsShown } = useSyncExternalStore(windows.store.subscribe, windows.store.getState);
  const { openings } = useSyncExternalStore(
    windows.project.store.subscribe,
    windows.project.store.getState,
  );
  // Another project has other versions, so nothing stays chosen.
  return isVersionsShown ? <Panel key={openings} windows={windows} /> : null;
}

function Panel({ windows }: VersionsPanelProps) {
  const { project, show, showVersions, goBack, openVersion } = windows;
  const { t, when, held, nameOf } = useWords();
  const { versions, isBusy } = useSyncExternalStore(
    windows.store.subscribe,
    windows.store.getState,
  );
  const { uid } = useSyncExternalStore(project.store.subscribe, project.store.getState);
  const [chosen, setChosen] = useState<number | null>(null);
  const headingId = useId();
  const rows = Array.isArray(versions) ? (versions as readonly ProjectVersionRow[]) : [];
  const version = rows.find(({ n }) => n === chosen);
  const wordOf = ({ name, savedAtMs }: ProjectVersionRow): string => name ?? when(savedAtMs);
  const detailOf = ({ name, savedAtMs, items }: ProjectVersionRow): string => {
    if (name !== null) return t('versions.named', { when: when(savedAtMs) });
    return items === null ? t('versions.damaged') : t('versions.automatic', { items: held(items) });
  };
  return (
    <section className={styles['panel']} aria-labelledby={headingId}>
      <div className={styles['panelHead']}>
        <h2 id={headingId} className={styles['panelTitle']}>
          {t('versions.title')}
        </h2>
        <IconButton
          label={t('versions.hide')}
          icon={CLOSE_GLYPH}
          onPress={() => {
            showVersions(false);
          }}
        />
      </div>
      <div className={styles['panelRows']}>
        <List label={t('versions.title')}>
          <ListRow label={t('versions.now')} detail={t('versions.nowText')} />
          {rows.map((row) => (
            <ListRow
              key={row.n}
              label={wordOf(row)}
              detail={detailOf(row)}
              isSelected={row.n === chosen}
              onPress={() => {
                setChosen(row.n);
              }}
            >
              {row.name !== null && <span className={styles['kept']}>{t('versions.kept')}</span>}
            </ListRow>
          ))}
        </List>
        {versions === null && (
          <p role="status" className={styles['note']}>
            {t('versions.loading')}
          </p>
        )}
        {versions === 'failed' && (
          <p role="alert" className={styles['note']}>
            {t('versions.failed')}
          </p>
        )}
        {Array.isArray(versions) && rows.length === 0 && (
          <p className={styles['note']}>{t('versions.none')}</p>
        )}
      </div>
      <div className={styles['panelFoot']}>
        {version !== undefined && (
          <>
            <Button
              variant="primary"
              isDisabled={isBusy || version.items === null}
              onPress={() => void goBack(version.n)}
            >
              <span className={styles['name']}>
                {t('versions.goBack', { name: wordOf(version) })}
              </span>
            </Button>
            <Button
              isDisabled={isBusy || version.items === null}
              onPress={() => {
                const name = t('versions.newName', {
                  project: nameOf(project.document.get(TITLE).name),
                  version: wordOf(version),
                });
                void openVersion(version.n, name);
              }}
            >
              {t('versions.openAsNew')}
            </Button>
            <div className={styles['pair']}>
              <Button
                variant="ghost"
                isDisabled={isBusy}
                onPress={() => {
                  show({ kind: 'name-version', version });
                }}
              >
                {t('versions.rename')}
              </Button>
              <Button
                variant="ghost"
                isDisabled={isBusy}
                onPress={() => {
                  show({ kind: 'remove-version', version });
                }}
              >
                {t('versions.remove')}
              </Button>
            </div>
          </>
        )}
        <Button
          isDisabled={isBusy || uid === null}
          onPress={() => {
            show({ kind: 'name-version', version: null });
          }}
        >
          {t('versions.keep')}
        </Button>
        <p className={styles['muted']}>{t('versions.help')}</p>
      </div>
    </section>
  );
}
