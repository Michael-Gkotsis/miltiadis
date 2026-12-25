import { useSyncExternalStore } from 'react';
import { isOnPack, type PackStore } from '@/entities/terrain-pack/index.ts';
import { MeasureList } from '@/features/measure/index.ts';
import {
  DrawnFigures,
  KeptList,
  useHasKept,
  type TerrainToolsProps,
} from '@/features/terrain-tools/index.ts';

/** What was drawn and kept on the map, as one list. */
export function DrawingsPart({
  packs,
  ...props
}: TerrainToolsProps & { readonly packs: PackStore }) {
  const { pack } = useSyncExternalStore(packs.store.subscribe, packs.store.getState);
  const hasKept = useHasKept(props);
  return (
    <>
      <KeptList {...props} />
      <MeasureList
        map={props.map}
        api={props.api}
        isAmongOthers={hasKept}
        isOnMap={(at) => pack === null || isOnPack(pack.manifest, at)}
        tells={(ground) => <DrawnFigures {...props} drawing={ground} />}
      />
    </>
  );
}
