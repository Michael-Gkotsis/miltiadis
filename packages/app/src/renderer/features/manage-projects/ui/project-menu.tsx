import { useRef, useState, useSyncExternalStore } from 'react';
import { TITLE } from '@/entities/map-project/index.ts';
import { useKeyOf } from '@/shared/lib/index.ts';
import { Button, ContextMenu, type ContextMenuItem } from '@/shared/ui/index.ts';
import type { ProjectWindows } from '../model/project-windows.ts';
import styles from './manage-projects.module.css';
import { useWords } from './use-words.ts';

interface ProjectMenuProps {
  readonly windows: ProjectWindows;
  /** What else can be done with the open project, before saving it. */
  readonly more?: readonly ContextMenuItem[];
}

/** The first item takes the focus, so that the arrows go on from there. */
const BY_KEY = 'keyboard';

/** The name of the open project; a press opens what can be done with projects. */
export function ProjectMenu({ windows, more = [] }: ProjectMenuProps) {
  const { project, show, showVersions, startNew, saveFile } = windows;
  const { t, nameOf } = useWords();
  const keyOf = useKeyOf();
  const { isVersionsShown } = useSyncExternalStore(windows.store.subscribe, windows.store.getState);
  const { file } = useSyncExternalStore(project.store.subscribe, project.store.getState);
  const { document } = project;
  const title = useSyncExternalStore(document.store.subscribe, () => document.get(TITLE));
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ x: number; y: number; pointer: string } | null>(null);
  const name = nameOf(title.name);

  const items: ContextMenuItem[] = [
    {
      id: 'projects',
      label: t('menu.projects'),
      shortcut: keyOf('projects'),
      onAction: () => {
        show({ kind: 'projects' });
      },
    },
    {
      id: 'new',
      label: t('menu.new'),
      shortcut: keyOf('newProject'),
      onAction: () => void startNew(),
    },
    {
      id: 'details',
      label: t('menu.details'),
      onAction: () => {
        show({ kind: 'details' });
      },
    },
    {
      id: 'versions',
      label: isVersionsShown ? t('menu.hideVersions') : t('menu.versions'),
      onAction: () => {
        showVersions(!isVersionsShown);
      },
    },
    ...more,
    {
      id: 'save',
      label: file === null ? t('menu.save') : t('menu.saveTo', { file: file.name }),
      shortcut: keyOf('saveFile'),
      onAction: () => void saveFile(),
    },
    ...(file === null
      ? []
      : [{ id: 'saveAs', label: t('menu.saveAs'), onAction: () => void saveFile(true) }]),
  ];

  return (
    <div ref={box} className={styles['menu']}>
      <Button
        variant="ghost"
        label={t('menu.open', { name })}
        onPress={() => {
          const { left = 0, bottom = 0 } = box.current?.getBoundingClientRect() ?? {};
          setAt({ x: left, y: bottom, pointer: BY_KEY });
        }}
      >
        <span className={styles['name']} title={name}>
          {name}
        </span>
        <svg className={styles['more']} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7 10l5 5 5-5" />
        </svg>
      </Button>
      <ContextMenu
        at={at}
        label={t('menu.label')}
        items={items}
        onClose={() => {
          setAt(null);
        }}
      />
    </div>
  );
}
