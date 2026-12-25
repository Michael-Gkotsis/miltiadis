import { useState, useSyncExternalStore } from 'react';
import type { PackStore } from '@/entities/terrain-pack/index.ts';
import { Callout } from '@/shared/ui/index.ts';
import type { ProjectWindows } from '../model/project-windows.ts';
import { useWords } from './use-words.ts';

interface ProjectMessagesProps {
  readonly windows: ProjectWindows;
  readonly packs: PackStore;
}

/** The messages that are read once for each opening; that about the pack also for each pack. */
const OLDER = 'older ';
const REPLACED = 'replaced ';
const PACK = 'pack ';

/** What a planner must know of the project that was opened, until they have read it. */
export function ProjectMessages({ windows, packs }: ProjectMessagesProps) {
  const { project, store, forgetRefusal, showVersions } = windows;
  const { t, refusal } = useWords();
  const state = useSyncExternalStore(project.store.subscribe, project.store.getState);
  const { window, refusal: code } = useSyncExternalStore(store.subscribe, store.getState);
  const { pack, status } = useSyncExternalStore(packs.store.subscribe, packs.store.getState);
  /** The messages that were read, each for one opening of a project. */
  const [read, setRead] = useState<readonly string[]>([]);
  const keyOf = (kind: string): string => `${kind} ${String(state.openings)}`;
  const isUnread = (kind: string): boolean => !read.includes(keyOf(kind));
  const dismiss = (kind: string) => ({
    label: t('dismiss'),
    onPress: () => {
      setRead([...read, keyOf(kind)]);
    },
  });
  const versions = {
    label: t('opened.showVersions'),
    onPress: () => {
      showVersions(true);
    },
  };
  const other =
    status === 'open' &&
    pack !== null &&
    state.pack !== null &&
    pack.manifest.contentHash !== state.pack.contentHash
      ? { made: state.pack.name, shown: pack.manifest.name }
      : null;
  return (
    <>
      {code !== null && window === null && (
        <Callout
          tone="danger"
          role="alert"
          title={t('refused.title')}
          actions={[{ label: t('dismiss'), onPress: forgetRefusal }]}
        >
          {refusal(code)}
        </Callout>
      )}
      {state.isOlder && isUnread(OLDER) && (
        <Callout
          tone="warning"
          role="status"
          title={t('opened.older')}
          actions={[versions, dismiss(OLDER)]}
        >
          {t('opened.olderText')}
        </Callout>
      )}
      {state.hasReplaced && isUnread(REPLACED) && (
        <Callout
          tone="info"
          role="status"
          title={t('opened.replaced')}
          actions={[versions, dismiss(REPLACED)]}
        >
          {t('opened.replacedText')}
        </Callout>
      )}
      {other !== null && isUnread(PACK + other.shown) && (
        <Callout
          tone="info"
          role="status"
          title={t('otherPack.title')}
          actions={[dismiss(PACK + other.shown)]}
        >
          {t('otherPack.text', other)}
        </Callout>
      )}
    </>
  );
}
