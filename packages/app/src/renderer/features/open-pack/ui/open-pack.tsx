import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { PackStore } from '@/entities/terrain-pack/index.ts';
import { openPackOf, type OpenPackDeps } from '../model/open-pack.ts';
import { OpenPackDialog } from './open-pack-dialog.tsx';
import { PackSection } from './pack-section.tsx';

export interface OpenPackProps {
  readonly api: OpenPackDeps['api'];
  readonly packs: PackStore;
  /** Its section shows; else only the dialog does, and what is dropped is still taken. */
  readonly isListed: boolean;
  /** Starts a new pack from the planner's own files. */
  readonly onNewPack: () => void;
  /** Takes what was dropped on the window and is no pack: map files for a new one. */
  readonly onMapFiles: (files: readonly File[]) => void;
  /** A dialog that takes map files is open: whatever is dropped belongs to it. */
  readonly isMakingPack: boolean;
  /**
   * Closes the dialog for a new pack, if it is open, because a finished one was dropped; `null` while what
   * is dropped belongs to the open pack.
   */
  readonly onFinishedPack: (() => void) | null;
  /** Buttons beside "Open…" for the pack that is open. */
  readonly actions?: ReactNode;
}

/** Whether what was dropped may be a pack: one folder or one zip. */
function mayBePack({ files, items }: DataTransfer): boolean {
  const [file] = files;
  if (files.length !== 1 || file === undefined) return false;
  return /\.zip$/i.test(file.name) || items[0]?.webkitGetAsEntry()?.isDirectory === true;
}

/** Whether the one thing that was dropped is named as a finished pack. */
const isNamedPack = ({ files }: DataTransfer): boolean =>
  files.length === 1 && /\.tpack(?:\.zip)?$/i.test(files[0]?.name ?? '');

/**
 * The open pack's section of the panel Pack and the dialog that opens another. It opens the last
 * pack when it first appears, or shows the dialog.
 */
export function OpenPack(props: OpenPackProps) {
  const { api, packs, isListed, onNewPack, onMapFiles, isMakingPack, onFinishedPack, actions } =
    props;
  const [model] = useState(() => openPackOf(api, packs));
  const pack = useSyncExternalStore(packs.store.subscribe, packs.store.getState);
  const state = useSyncExternalStore(model.store.subscribe, model.store.getState);

  useEffect(() => {
    const stop = model.connect();
    void model.restore();
    return stop;
  }, [model]);

  useEffect(() => {
    // The whole window takes a dropped pack. Electron opens nothing by itself (`navigateOnDragDrop`).
    const over = (event: DragEvent): void => {
      if (event.dataTransfer?.types.includes('Files') !== true) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
    };
    const drop = (event: DragEvent): void => {
      const { dataTransfer } = event;
      // Read now: the event gives nothing any more once this function has returned.
      const files = [...(dataTransfer?.files ?? [])];
      const [file] = files;
      if (dataTransfer === null || file === undefined) return;
      event.preventDefault();
      const isInstead = onFinishedPack !== null && isNamedPack(dataTransfer);
      if (isInstead) onFinishedPack();
      if ((isMakingPack && !isInstead) || !mayBePack(dataTransfer)) {
        model.hide();
        onMapFiles(files);
        return;
      }
      void model.openDropped(file).then((isNoPack) => {
        if (isNoPack) onMapFiles(files);
      });
    };
    // `dragenter` too: without it Chromium refuses a drop that comes right after what lies under it changed,
    // such as on a dialog that has just appeared.
    document.addEventListener('dragenter', over);
    document.addEventListener('dragover', over);
    document.addEventListener('drop', drop);
    return () => {
      document.removeEventListener('dragenter', over);
      document.removeEventListener('dragover', over);
      document.removeEventListener('drop', drop);
    };
  }, [model, isMakingPack, onFinishedPack, onMapFiles]);

  return (
    <>
      {isListed && (
        <PackSection pack={pack} onOpen={model.show} onNewPack={onNewPack} actions={actions} />
      )}
      <OpenPackDialog model={model} state={state} pack={pack} onNewPack={onNewPack} />
    </>
  );
}
