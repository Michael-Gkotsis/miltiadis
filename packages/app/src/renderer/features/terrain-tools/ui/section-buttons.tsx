import { outputMarking, type Settings } from '@miltiadis/domain';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useKindWord } from '@/entities/ground/index.ts';
import { mapSettingsOf } from '@/shared/config/index.ts';
import { Button, ContextMenu, type ContextMenuItem } from '@/shared/ui/index.ts';
import type { Api } from '@/shared/api/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import { sectionCsv } from '../lib/section-csv.ts';
import { sectionPicture } from '../lib/section-picture.ts';
import styles from './terrain-tools.module.css';
import type { SectionViewState } from './use-section-view.ts';
import type { SectionWords } from './use-section-words.ts';

interface SectionButtonsProps {
  readonly view: SectionViewState;
  readonly words: SectionWords;
  readonly api: Pick<Api, 'export'> & { readonly settings: Settings };
  readonly terrain: TerrainClient;
  readonly markingOf: () => string;
  readonly title: string;
  /** What the card says above the chart, line by line. */
  readonly lines: readonly string[];
}

type Note = 'saved' | 'failed' | null;

/** The views of a section, and saving it as a picture or as a table. */
export function SectionButtons(props: SectionButtonsProps) {
  const { view, words, api, terrain, markingOf, title, lines } = props;
  const { t } = useTranslation('terrain-tools');
  const box = useRef<HTMLSpanElement>(null);
  const [at, setAt] = useState<{ readonly x: number; readonly y: number } | null>(null);
  const [note, setNote] = useState<Note>(null);
  const { shown, cursor } = view;
  const kindWord = useKindWord();
  const { marks } = words;
  if (shown === null || marks === null) return null;

  const save = async (kind: 'png' | 'csv', bytes: () => Promise<Uint8Array>): Promise<void> => {
    setNote(null);
    try {
      const reply = await api.export.saveFile(kind, title, await bytes());
      if (!reply.ok) setNote('failed');
      else if (reply.value.saved) setNote('saved');
    } catch {
      setNote('failed');
    }
  };
  const picture = (): Promise<Uint8Array> => {
    const state = terrain.store.getState();
    const marking = outputMarking(markingOf());
    return sectionPicture({
      title,
      legend: words.legend,
      section: shown.section,
      isTrueScale: view.isTrueScale,
      lines: [...lines, ...(words.part === null ? [] : [words.part.main])],
      marks: { ...marks, cursor },
      scale: words.scaleOf,
      foot: [
        ...(marking === null ? [] : [marking]),
        ...(state.status === 'ready' ? [state.manifest.attribution] : []),
      ],
    });
  };
  const table = (): Promise<Uint8Array> => {
    const { system } = mapSettingsOf(api.settings).store.getState();
    return Promise.resolve(
      sectionCsv(shown, view, system, {
        distance: t('table.distance'),
        ground: t('table.ground'),
        object: t('table.object'),
        line: t('table.line'),
        slope: t('table.slope'),
        kind: t('table.kind'),
        latitude: t('table.latitude'),
        longitude: t('table.longitude'),
        reference: t('table.reference'),
        kindOf: kindWord,
      }),
    );
  };
  const items: ContextMenuItem[] = [
    {
      id: 'png',
      label: t('save.picture'),
      description: t('save.pictureHint'),
      onAction: () => {
        void save('png', picture);
      },
    },
    {
      id: 'csv',
      label: t('save.table'),
      description: t('save.tableHint'),
      onAction: () => {
        void save('csv', table);
      },
    },
  ];
  return (
    <span ref={box} className={styles['buttons']}>
      <span role="status" className={styles['detail']}>
        {note === null ? '' : note === 'saved' ? t('save.saved') : t('save.failed')}
      </span>
      {!view.isTable && (
        <Button
          variant="ghost"
          isPressed={view.isTrueScale}
          onPress={() => {
            view.toggle('isTrueScale');
          }}
        >
          {t('scale.button')}
        </Button>
      )}
      <Button
        variant="ghost"
        isPressed={view.hasSlopes}
        onPress={() => {
          view.toggle('hasSlopes');
        }}
      >
        {t('grades.button')}
      </Button>
      <Button
        variant="ghost"
        isPressed={view.isTable}
        onPress={() => {
          view.toggle('isTable');
        }}
      >
        {t('table.show')}
      </Button>
      <Button
        variant="ghost"
        onPress={() => {
          const rect = box.current?.getBoundingClientRect();
          if (rect !== undefined) setAt({ x: rect.right, y: rect.bottom });
        }}
      >
        {t('save.button')}
      </Button>
      <ContextMenu
        at={at}
        label={t('save.button')}
        items={items}
        onClose={() => {
          setAt(null);
        }}
      />
    </span>
  );
}
