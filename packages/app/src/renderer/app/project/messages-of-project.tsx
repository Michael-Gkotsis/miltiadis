import { useSyncExternalStore } from 'react';
import type { PackStore } from '@/entities/terrain-pack/index.ts';
import { ProjectMessages } from '@/features/manage-projects/index.ts';
import { useChangedAnswers } from '@/features/terrain-tools/index.ts';
import type { WindowProject } from './start-project.ts';

interface MessagesOfProjectProps {
  readonly project: WindowProject;
  readonly packs: PackStore;
}

/** What a planner must know of the project, with what its answers and its pack have to say. */
export function MessagesOfProject({ project, packs }: MessagesOfProjectProps) {
  const { windows, answers, pack } = project;
  const { isMissing } = useSyncExternalStore(pack.store.subscribe, pack.store.getState);
  return (
    <ProjectMessages
      windows={windows}
      packs={packs}
      answers={useChangedAnswers(answers)}
      isPackMissing={isMissing}
      onFirstPack={pack.useFirst}
      onChoosePack={pack.choose}
    />
  );
}
