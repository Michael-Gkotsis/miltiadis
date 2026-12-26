import type { ReactNode } from 'react';
import { useSyncExternalStore } from 'react';
import { useCommandOf } from '@/shared/lib/index.ts';
import { CardRow, FOLDER_GLYPH } from '@/shared/ui/index.ts';
import type { ProjectWindows } from '../model/project-windows.ts';
import { useWords } from './use-words.ts';

const glyph = (path: string): ReactNode => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={path} />
  </svg>
);
const NEW = glyph('M6 3h8l5 5v13H6zM14 3v5h5M12 11v7M8.5 14.5h7');
const NAME = glyph('M3 12V3h9l9 9-9 9zM7.5 7.5v.01');
const SAVE = glyph('M4 4h13l3 3v13H4zM8 4v5h8V4M7 20v-7h10v7');
const KEEP = glyph('M6 3h12v18l-6-5-6 5zM12 6v6M9 9h6');
const VERSIONS = glyph('M12 3a9 9 0 1 1-8 5M4 3v5h5M12 7v5l3 2');

/** What can be done with projects and with the open one, as rows of the card "Project". */
export function ProjectRows({ windows }: { readonly windows: ProjectWindows }) {
  const { project, saveFile } = windows;
  const { t } = useWords();
  const commandOf = useCommandOf();
  const { isVersionsShown } = useSyncExternalStore(windows.store.subscribe, windows.store.getState);
  const { file } = useSyncExternalStore(project.store.subscribe, project.store.getState);
  return (
    <>
      <CardRow {...commandOf('projects')} icon={FOLDER_GLYPH} label={t('menu.projects')} />
      <CardRow {...commandOf('newProject')} icon={NEW} label={t('menu.new')} />
      <CardRow {...commandOf('projectDetails')} icon={NAME} label={t('menu.details')} />
      <CardRow
        {...commandOf('saveFile')}
        icon={SAVE}
        label={file === null ? t('menu.save') : t('menu.saveTo', { file: file.name })}
      />
      {file !== null && (
        <CardRow icon={SAVE} label={t('menu.saveAs')} onPress={() => void saveFile(true)} />
      )}
      <CardRow {...commandOf('saveVersion')} icon={KEEP} label={t('menu.saveVersion')} />
      <CardRow
        {...commandOf('versions')}
        icon={VERSIONS}
        label={isVersionsShown ? t('menu.hideVersions') : t('menu.versions')}
      />
    </>
  );
}
