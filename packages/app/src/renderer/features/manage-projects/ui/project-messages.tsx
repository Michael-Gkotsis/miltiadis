import { useState, useSyncExternalStore } from 'react';
import type { PackStore } from '@/entities/terrain-pack/index.ts';
import { Callout, Dialog, List, ListRow } from '@/shared/ui/index.ts';
import type { ProjectWindows } from '../model/project-windows.ts';
import { useWords } from './use-words.ts';

interface ProjectMessagesProps {
  readonly windows: ProjectWindows;
  readonly packs: PackStore;
  /** What was worked out again on another pack than that of the project, and what of it changed. */
  readonly answers: {
    readonly again: number;
    readonly changed: readonly {
      readonly id: number;
      readonly title: string;
      readonly was: string;
      readonly now: string;
    }[];
  };
  /** The pack of the project was looked for and is not in the library. */
  readonly isPackMissing: boolean;
  readonly onFirstPack: () => void;
  /** Lets the planner choose a pack. */
  readonly onChoosePack: () => void;
}

/** The messages that are read once for each opening; that about the pack also for each pack. */
const OLDER = 'older ';
const REPLACED = 'replaced ';
const PACK = 'pack ';

/** What a planner must know of the project that was opened, until they have read it. */
export function ProjectMessages(props: ProjectMessagesProps) {
  const { windows, packs, answers, isPackMissing, onFirstPack, onChoosePack } = props;
  const { project, store, forgetRefusal, showVersions } = windows;
  const { t, refusal } = useWords();
  const state = useSyncExternalStore(project.store.subscribe, project.store.getState);
  const { window, refusal: code } = useSyncExternalStore(store.subscribe, store.getState);
  const { pack, status, patches } = useSyncExternalStore(
    packs.store.subscribe,
    packs.store.getState,
  );
  /** The messages that were read, each for one opening of a project. */
  const [read, setRead] = useState<readonly string[]>([]);
  const [isListed, setIsListed] = useState(false);
  const { again, changed } = answers;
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
  const { openedWith } = state;
  const isOpen = status === 'open' && pack !== null;
  const lie = patches.map(({ contentHash }) => contentHash);
  const isOtherPack = isOpen && pack.manifest.contentHash !== openedWith?.contentHash;
  const isOther = isOtherPack || lie.join() !== openedWith?.patches.join();
  const other =
    isOpen && openedWith !== null && isOther
      ? { made: openedWith.name, shown: pack.manifest.name }
      : null;
  // Said again for each pack that is put under the project.
  const otherKey = PACK + [pack?.manifest.contentHash, ...lie].join();
  const isMissing = isPackMissing && openedWith !== null && pack === null && status !== 'opening';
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
      {isMissing && (
        <Callout
          tone="warning"
          role="status"
          title={t('otherPack.missing')}
          actions={[{ label: t('otherPack.choose'), onPress: onChoosePack }]}
        >
          {t('otherPack.missingText', { made: openedWith.name })}
        </Callout>
      )}
      {other !== null && isUnread(otherKey) && (
        <Callout
          tone="info"
          role="status"
          title={isOtherPack ? t('otherPack.title') : t('otherPack.heights')}
          actions={[
            ...(changed.length === 0
              ? []
              : [
                  {
                    label: t('otherPack.show'),
                    onPress: () => {
                      setIsListed(true);
                    },
                  },
                ]),
            ...(isOtherPack && !isPackMissing
              ? [{ label: t('otherPack.first'), onPress: onFirstPack }]
              : []),
            dismiss(otherKey),
          ]}
        >
          {isOtherPack ? t('otherPack.text', other) : t('otherPack.heightsText', other)}
          {again > 0 && ` ${t('otherPack.again', { again, changed: changed.length })}`}
        </Callout>
      )}
      {isListed && other !== null && (
        <Dialog
          isOpen
          onOpenChange={setIsListed}
          title={t('otherPack.changed')}
          closeLabel={t('close')}
        >
          <List label={t('otherPack.changed')}>
            {changed.map(({ id, title, was, now }) => (
              <ListRow key={id} label={title} detail={t('otherPack.wasNow', { was, now })} />
            ))}
          </List>
        </Dialog>
      )}
    </>
  );
}
