import { useState, useSyncExternalStore } from 'react';
import { ToggleButton } from 'react-aria-components/ToggleButton';
import { useTranslation } from 'react-i18next';
import { measureSessionOf, useToolFace, type MeasureTool } from '@/features/measure/index.ts';
import {
  terrainToolsOf,
  useTerrainFace,
  type TerrainTool,
} from '@/features/terrain-tools/index.ts';
import { runCommand } from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { Tooltip } from '@/shared/ui/index.ts';
import type { MapCardProps } from './cards/map-props.ts';
import styles from './top-bar.module.css';

type Hand = Exclude<MeasureTool, 'select'> | TerrainTool;

const isOfTerrain = (tool: Hand): tool is TerrainTool =>
  tool === 'sight' || tool === 'profile' || tool === 'view';

/**
 * The tool in hand, or the one that was in hand last: a press puts it down or takes it up again, so that a
 * tool that is used over and over needs its card only once.
 */
export function ToolChip(props: MapCardProps & { readonly map: MapAdapter }) {
  const { map, terrain, api } = props;
  const { t } = useTranslation('top-bar');
  const [measure] = useState(() => measureSessionOf(map, api.settings));
  const [tools] = useState(() => terrainToolsOf(map, terrain, api.settings));
  const faceOf = useToolFace();
  const terrainFaceOf = useTerrainFace();
  const ofTerrain = useSyncExternalStore(tools.store.subscribe, () => tools.store.getState().tool);
  const ofMeasure = useSyncExternalStore(measure.store.subscribe, () => {
    const { draft, isSuspended } = measure.store.getState();
    return isSuspended || draft.tool === 'select' ? null : draft.tool;
  });
  const hand: Hand | null = ofTerrain ?? ofMeasure;
  const typeId = useSyncExternalStore(
    measure.store.subscribe,
    () => measure.store.getState().nextTypeId,
  );
  const ownTypes = useSyncExternalStore(
    measure.store.subscribe,
    () => measure.store.getState().ownTypes,
  );
  const [last, setLast] = useState<{ tool: Hand; typeId: number | null } | null>(null);
  if (hand !== null && (hand !== last?.tool || typeId !== last.typeId))
    setLast({ tool: hand, typeId });
  if (last === null) return null;
  const shown = last.tool;
  // One that was removed since leaves its plain tool.
  const type = ownTypes.find(({ id, kind }) => id === last.typeId && kind === shown);
  const { label, icon } = isOfTerrain(shown) ? terrainFaceOf(shown) : faceOf(shown, type);

  const change = (): void => {
    if (isOfTerrain(shown)) {
      if (hand === null) {
        // As its key: it says why where the ground cannot be asked.
        runCommand(shown);
      } else tools.choose(null);
    } else if (hand === null && type !== undefined) measure.drawType(type);
    else {
      measure.send({ type: 'choose', tool: hand === null ? shown : 'select' }, false);
    }
    map.focus();
  };
  return (
    <Tooltip text={label} isUnder hint={hand === null ? t('chip.takeUp') : t('chip.putDown')}>
      {(describedBy) => (
        <ToggleButton
          className={styles['chip'] ?? ''}
          aria-label={t('chip.label', { name: label })}
          {...(describedBy === undefined ? {} : { 'aria-describedby': describedBy })}
          isSelected={hand !== null}
          onChange={change}
        >
          {icon}
          <span className={styles['chipName']}>{label}</span>
        </ToggleButton>
      )}
    </Tooltip>
  );
}
