import { useEffect, useState, useSyncExternalStore } from 'react';
import type { PackStore } from '@/entities/terrain-pack/index.ts';
import { openPackOf, type OpenPackDeps } from '../model/open-pack.ts';
import { OpenPackDialog } from './open-pack-dialog.tsx';
import { PackSection } from './pack-section.tsx';

export interface OpenPackProps {
  readonly api: OpenPackDeps['api'];
  readonly packs: PackStore;
}

/**
 * The open pack's section of the layers panel and the dialog that opens another. It opens the last
 * pack when it first appears, or shows the dialog.
 */
export function OpenPack({ api, packs }: OpenPackProps) {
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
      const file = event.dataTransfer?.files[0];
      if (file === undefined) return;
      event.preventDefault();
      void model.openDropped(file);
    };
    document.addEventListener('dragover', over);
    document.addEventListener('drop', drop);
    return () => {
      document.removeEventListener('dragover', over);
      document.removeEventListener('drop', drop);
    };
  }, [model]);

  return (
    <>
      <PackSection pack={pack} onOpen={model.show} />
      <OpenPackDialog model={model} state={state} pack={pack} />
    </>
  );
}
