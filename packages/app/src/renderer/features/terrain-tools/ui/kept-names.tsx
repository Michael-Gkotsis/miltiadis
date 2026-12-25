import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { TextField } from '@/shared/ui/index.ts';
import { placeNames, titleOf } from '../lib/names.ts';
import type { Kept } from '../model/kept.ts';
import type { TerrainTools } from '../model/terrain-tools.ts';
import styles from './terrain-tools.module.css';
import { useNames } from './use-names.ts';

interface KeptNamesProps {
  readonly kept: Kept;
  readonly tools: TerrainTools;
  /** Whether the label takes the focus, since names were asked for. */
  readonly isNaming: boolean;
}

/** The label and the names of what is kept: they show on the map and in the card as they are typed. */
export function KeptNames({ kept, tools, isNaming }: KeptNamesProps) {
  const { t } = useTranslation('terrain-tools');
  const words = useNames();
  const isDisabled = useSyncExternalStore(tools.store.subscribe, () => tools.isLocked(kept.id));
  const { id, kind, label, names } = kept;
  const usual = placeNames({ kind, names: { a: '', b: '' } }, words);
  const isView = kind === 'view';
  return (
    <div className={styles['fields']}>
      <TextField
        label={isView ? t('kept.label') : t('kept.lineLabel')}
        isDisabled={isDisabled}
        value={label}
        placeholder={titleOf({ ...kept, label: '' }, words)}
        autoFocus={isNaming}
        onChange={(text) => {
          tools.rename(id, { label: text });
        }}
      />
      <TextField
        label={isView ? t('kept.nameOfPlace') : t('kept.nameOf', { end: 'A' })}
        isDisabled={isDisabled}
        value={names.a}
        placeholder={usual.a}
        onChange={(a) => {
          tools.rename(id, { names: { ...names, a } });
        }}
      />
      {!isView && (
        <TextField
          label={t('kept.nameOf', { end: 'B' })}
          isDisabled={isDisabled}
          value={names.b}
          placeholder={usual.b}
          onChange={(b) => {
            tools.rename(id, { names: { ...names, b } });
          }}
        />
      )}
    </div>
  );
}
