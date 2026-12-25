import type { SavedVideo } from '@miltiadis/domain';
import { useTranslation } from 'react-i18next';
import { Button, IconButton, List, ListRow } from '@/shared/ui/index.ts';
import { rowKeyOf, rowsOf, type Row } from '../lib/rows.ts';
import type { Studio, StudioThing } from '../model/studio.ts';
import { ADD, thingGlyph } from './glyphs.tsx';
import styles from './things-list.module.css';
import { useNames } from './use-names.ts';
import { useThings, useVideo } from './use-studio.ts';

interface ThingsListProps {
  readonly studio: Studio;
  readonly video: SavedVideo;
}

const keyOf = ({ of, id }: StudioThing): string => `${of}/${String(id)}`;

/** The glyph of a thing in the colour that it has on the map. */
export function ThingMark({
  row,
  things,
}: {
  readonly row: Pick<Row, 'thing'>;
  readonly things: readonly StudioThing[];
}) {
  const { thing } = row;
  const drawn = things.find((each) => keyOf(each) === rowKeyOf(thing));
  const isOfVideo = thing.of === 'view' || thing.of === 'words' || thing.of === 'layer';
  const sort = isOfVideo ? thing.of : (drawn?.sort ?? 'line');
  return (
    <span className={styles['mark']} style={{ color: drawn?.color ?? 'var(--muted)' }}>
      {thingGlyph(sort)}
    </span>
  );
}

/** What is on the map and in the video, and what each does first. */
export function ThingsList({ studio, video }: ThingsListProps) {
  const { t } = useTranslation('studio');
  const { step } = useVideo(studio);
  const things = useThings(studio);
  const { thingName, stepWord } = useNames(studio);
  const { videos } = studio;
  const rows = rowsOf(video.steps);
  const chosen = step === null ? null : rowKeyOf(step.thing);
  const missing = things.filter((thing) => rows.every(({ key }) => key !== keyOf(thing)));
  const others = studio
    .layers()
    .filter(({ layer }) => rows.every(({ key }) => key !== rowKeyOf({ of: 'layer', layer })));
  const atMs = (): number => Math.round(studio.store.getState().atMs);
  return (
    <section className={styles['panel']} aria-label={t('list.label')}>
      <h2 className={styles['heading']}>{t('list.label')}</h2>
      <div className={styles['things']}>
        {things.length === 0 && <p className={styles['note']}>{t('list.empty')}</p>}
        <List label={t('list.label')}>
          {rows.map((row) => {
            const steps = row.lanes.flat().sort((a, b) => a.startMs - b.startMs);
            const [first] = steps;
            if (first === undefined) return null;
            const words = steps.map((each) => stepWord(each, video.view.zoomMilli));
            return (
              <ListRow
                key={row.key}
                label={thingName(first, video)}
                detail={[...new Set(words)].join(', ')}
                mark={<ThingMark row={row} things={things} />}
                isSelected={row.key === chosen}
                onPress={() => {
                  studio.pick(first.id);
                }}
              />
            );
          })}
          {missing.map((thing) => (
            <ListRow
              key={keyOf(thing)}
              label={thing.name}
              detail={t('list.none')}
              mark={<ThingMark row={{ thing: missingThing(thing) }} things={things} />}
              isFaded
            >
              <IconButton
                label={t('list.add', { name: thing.name })}
                words={t('list.add', { name: '' }).trim()}
                icon={ADD}
                onPress={() => {
                  studio.pick(videos.addThing(video.id, thing, atMs()));
                }}
              />
            </ListRow>
          ))}
        </List>
        {others.length > 0 && (
          <>
            <h3 className={styles['heading']}>{t('list.layers')}</h3>
            <List label={t('list.layers')}>
              {others.map(({ layer, name }) => (
                <ListRow
                  key={layer}
                  label={name}
                  detail={t('list.asOnMap')}
                  mark={<ThingMark row={{ thing: { of: 'layer', layer } }} things={things} />}
                  isFaded
                >
                  <IconButton
                    label={t('list.add', { name })}
                    words={t('list.add', { name: '' }).trim()}
                    icon={ADD}
                    onPress={() => {
                      studio.pick(videos.addLayer(video.id, layer, atMs()));
                    }}
                  />
                </ListRow>
              ))}
            </List>
          </>
        )}
      </div>
      <Button
        icon={ADD}
        onPress={() => {
          studio.pick(videos.addWords(video.id, t('list.wordsNew'), atMs()));
        }}
      >
        {t('list.words')}
      </Button>
      <Button
        isDisabled={things.length === 0}
        onPress={() => {
          studio.make('', true);
        }}
      >
        {t('list.all')}
      </Button>
    </section>
  );
}

const missingThing = ({ of, id }: StudioThing): Row['thing'] =>
  of === 'kept' ? { of, id } : { of, id, part: 'all', ring: null };
