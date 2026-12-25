import { useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { Api } from '@/shared/api/index.ts';
import { mapSettingsOf } from '@/shared/config/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { hasFill } from '../model/kinds.ts';
import { measureSessionOf } from '../model/measure-session.ts';
import { ChangeEditor } from './change-editor.tsx';
import { LookEditor } from './look-editor.tsx';
import styles from './measure-editor.module.css';
import { PaintChoice } from './paint-choice.tsx';
import { useWording } from './use-wording.ts';

interface SeveralLookProps {
  readonly map: MapAdapter;
  readonly api: Pick<Api, 'settings'>;
}

/** The colour, the look and the other changes of the drawings that are chosen together. */
export function SeveralLook({ map, api }: SeveralLookProps) {
  const { t } = useTranslation('drawing');
  const [session] = useState(() => measureSessionOf(map, api.settings));
  const words = useWording(mapSettingsOf(api.settings));
  const { subscribe, getState } = session.store;
  const several = useSyncExternalStore(subscribe, () => getState().several);
  const pickedId = useSyncExternalStore(subscribe, () => getState().picked?.id);
  const committed = useSyncExternalStore(subscribe, () => getState().committed);
  const chosen = committed.filter(({ id }) => several.includes(id) || id === pickedId);
  const [first] = chosen;
  if (first === undefined) return null;
  const ids = chosen.map(({ id }) => id);
  return (
    <div className={styles['fields']}>
      <PaintChoice
        of={t('several.label')}
        value={first.paint}
        onChange={(paint) => {
          session.arrange.alter(ids, (each) => ({ ...each, paint }));
        }}
      />
      <LookEditor
        of={t('several.label')}
        hasEnds
        hasFill={chosen.some(({ kind }) => hasFill(kind))}
        value={first.look}
        paint={first.paint}
        onChange={(look) => {
          // Only what was changed: each keeps the rest of its own look.
          const changed = Object.entries(look).filter(([key, value]) => {
            // SAFETY: the keys of a look are those of its type.
            return first.look[key as keyof typeof look] !== value;
          });
          session.arrange.look(ids, Object.fromEntries(changed));
        }}
      />
      <ChangeEditor session={session} words={words} chosen={chosen} />
    </div>
  );
}
