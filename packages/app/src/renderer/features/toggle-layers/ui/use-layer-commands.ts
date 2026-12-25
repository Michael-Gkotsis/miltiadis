import type { ReferenceSystemId } from '@miltiadis/domain';
import { useTranslation } from 'react-i18next';
import { useCommands } from '@/shared/lib/index.ts';
import { LAYER_SECTIONS, type LayerStore } from '../model/layer-store.ts';
import { useTexts, type SwitchedGroup } from './layer-switch.tsx';

interface LayerCommandsProps {
  readonly layers: LayerStore;
  /** The reference system whose grid the `mgrs-grid` group draws. */
  readonly system: ReferenceSystemId;
  readonly hasImagery: boolean;
}

/** The keys of the layers: each shows a layer or hides it, and says which, also with the panel closed. */
export function useLayerCommands({ layers, system, hasImagery }: LayerCommandsProps): void {
  const { t } = useTranslation('toggle-layers');
  const texts = useTexts(system);
  const toggle = (group: SwitchedGroup) => (): string | undefined => {
    const { visible, hiddenSections } = layers.store.getState();
    if (visible === null) return undefined;
    if (group === 'imagery' && !hasImagery) return t('said.noImagery');
    const hidden = hiddenSections.find((section) =>
      LAYER_SECTIONS[section].some((each) => each === group),
    );
    // What is asked for is seen: a hidden section is shown again with it.
    const isShown = visible[group] !== false && hidden === undefined;
    if (hidden !== undefined) layers.setSection(hidden, true);
    layers.set(group, !isShown);
    const { label: name } = texts[group];
    return isShown ? t('said.off', { name }) : t('said.on', { name });
  };
  useCommands({
    imageryLayer: toggle('imagery'),
    hillshadeLayer: toggle('hillshade'),
    contoursLayer: toggle('contours'),
    landcoverLayer: toggle('landcover'),
    roadsLayer: toggle('roads'),
    waterLayer: toggle('water'),
    buildingsLayer: toggle('buildings'),
    namesLayer: toggle('labels'),
    gridLayer: toggle('mgrs-grid'),
    drawingsLayer: toggle('measure'),
    ringsLayer: toggle('range-rings'),
  });
}
