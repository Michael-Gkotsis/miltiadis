import type { ReferenceSystemId } from '@miltiadis/domain';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useStore } from 'zustand';
import { useCommandOf, type Shortcut } from '@/shared/lib/index.ts';
import { CardTile } from '@/shared/ui/index.ts';
import { textsOf, type SwitchedGroup } from '../lib/names.ts';
import { LAYER_SECTIONS, type LayerStore } from '../model/layer-store.ts';

const glyph = (path: string): ReactNode => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={path} />
  </svg>
);

/** The layers in the order of the tiles, each with the command that switches it. */
const TILES: readonly {
  readonly group: SwitchedGroup;
  readonly command: Shortcut;
  readonly icon: ReactNode;
}[] = [
  {
    group: 'imagery',
    command: 'imageryLayer',
    icon: glyph('M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 5'),
  },
  {
    group: 'hillshade',
    command: 'hillshadeLayer',
    icon: glyph('M3 18l6-10 5 8 2-3 5 5zM9 8v10'),
  },
  {
    group: 'contours',
    command: 'contoursLayer',
    icon: glyph(
      'M12 5c5 0 9 3 9 7s-4 7-9 7-9-3-9-7 4-7 9-7M12 9c3 0 5 1 5 3s-2 3-5 3-5-1-5-3 2-3 5-3',
    ),
  },
  {
    group: 'landcover',
    command: 'landcoverLayer',
    icon: glyph('M12 3l5 8h-3l4 6H6l4-6H7zM12 17v4'),
  },
  {
    group: 'roads',
    command: 'roadsLayer',
    icon: glyph('M8 3L4 21M16 3l4 18M12 4v3M12 11v3M12 18v3'),
  },
  {
    group: 'water',
    command: 'waterLayer',
    icon: glyph('M3 8c3-3 6 3 9 0s6 3 9 0M3 15c3-3 6 3 9 0s6 3 9 0'),
  },
  {
    group: 'buildings',
    command: 'buildingsLayer',
    icon: glyph('M4 21V8l7-4v17M11 21V10h9v11M2 21h20M14 14h3M14 17h3'),
  },
  {
    group: 'labels',
    command: 'namesLayer',
    icon: glyph('M4 18l5-13 5 13M6 13h6M16 12h5M16 18h5'),
  },
  { group: 'mgrs-grid', command: 'gridLayer', icon: glyph('M8 3v18M16 3v18M3 8h18M3 16h18') },
  {
    group: 'measure',
    command: 'drawingsLayer',
    icon: glyph('M4 20l1-5L16 4l4 4L9 19zM13 7l4 4'),
  },
  {
    group: 'range-rings',
    command: 'ringsLayer',
    icon: glyph('M12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18'),
  },
];

interface LayerTilesProps {
  readonly layers: LayerStore;
  /** The reference system whose grid the tile of the grid is called for. */
  readonly system: ReferenceSystemId;
  readonly hasImagery: boolean;
}

/** A switch for each layer of the map, side by side. Their strengths are in the panel "Layers". */
export function LayerTiles({ layers, system, hasImagery }: LayerTilesProps) {
  const { t } = useTranslation('toggle-layers');
  const commandOf = useCommandOf();
  const { visible, hiddenSections } = useStore(layers.store);
  const texts = textsOf(t, system);
  const isHidden = (group: SwitchedGroup): boolean =>
    hiddenSections.some((section) => LAYER_SECTIONS[section].some((each) => each === group));
  return TILES.map(({ group, command, icon }) => {
    const { label, description } = texts[group];
    const isMissing = group === 'imagery' && !hasImagery;
    const { isDisabled, ...act } = commandOf(command);
    const hint = isMissing ? t('said.noImagery') : description;
    return (
      <CardTile
        key={group}
        {...act}
        label={label}
        {...(hint === undefined ? {} : { hint })}
        icon={icon}
        isSelected={!isMissing && visible?.[group] !== false && !isHidden(group)}
        isDisabled={isDisabled || isMissing}
        staysOpen
      />
    );
  });
}
