/**
 * The drawing tools, as the card "Draw" of the bar at the top shows them (ADR-0074, ADR-0101).
 *
 * @remarks
 * Owns: which tools the card offers and in what order, and the planner's own types under them.
 * Does not own: the names of the tools (`draw-tools.ts`), what a tool does (`../model`), the measuring tools
 * (`measure-tiles.tsx`) or the card itself (`widgets/top-bar`).
 * Runs in: Electron renderer.
 */
import { useEffect, useEffectEvent, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { Api } from '@/shared/api/index.ts';
import { showCard } from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { CardRow, CardSection, CardTile } from '@/shared/ui/index.ts';
import { hasFill } from '../model/kinds.ts';
import { measureSessionOf } from '../model/measure-session.ts';
import type { OwnType } from '../model/own-types.ts';
import { kindOnKey, useDrawTools, type DrawKind } from './draw-tools.ts';
import styles from './draw-tiles.module.css';
import { FillPicture, LinePicture } from './look-picture.tsx';
import { MarkerPicture } from './marker-picture.tsx';
import { glyphOf } from './tool-glyphs.tsx';

export interface ToolTilesProps {
  readonly map: MapAdapter;
  readonly api: Pick<Api, 'settings'>;
}

const HAS_KEYS = 'input, textarea, [role="dialog"], [role="menu"]';

/** The tools for drawing and the types that the planner made. */
export function DrawTiles({ map, api }: ToolTilesProps) {
  const { t } = useTranslation('drawing');
  const tools = useDrawTools();
  const [session] = useState(() => measureSessionOf(map, api.settings));
  const { subscribe, getState } = session.store;
  const chosen = useSyncExternalStore(subscribe, () => getState().draft.tool);
  const isSuspended = useSyncExternalStore(subscribe, () => getState().isSuspended);
  const ownTypes = useSyncExternalStore(subscribe, () => getState().ownTypes);
  const groups: readonly { readonly title: string; readonly kinds: readonly DrawKind[] }[] = [
    { title: t('palette.lines'), kinds: ['line', 'freehand', 'arrow', 'corridor'] },
    {
      title: t('palette.areas'),
      kinds: ['closed', 'free-area', 'rectangle', 'circle', 'ellipse', 'sector', 'wide-arrow'],
    },
    { title: t('palette.places'), kinds: ['marker', 'text', 'note'] },
  ];
  const choose = (kind: DrawKind): void => {
    session.send({ type: 'choose', tool: kind }, false);
    map.focus();
  };
  /** The second letter, after the one that opened the card. */
  const onKey = useEffectEvent((event: KeyboardEvent): void => {
    if (event.ctrlKey || event.altKey || event.shiftKey || event.metaKey || event.repeat) return;
    // A window that a key opened over the card has the keyboard to itself.
    if (!(event.target instanceof Element) || event.target.closest(HAS_KEYS) !== null) return;
    const kind = kindOnKey(event.code);
    if (kind === undefined || tools[kind].letter === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    showCard(null);
    choose(kind);
  });
  // Wherever the focus is while the card is open: a press on the card itself takes it away from the tiles.
  useEffect(() => {
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
    };
  }, []);
  return (
    <>
      {groups.map(({ title, kinds }) => (
        <CardSection key={kinds[0]} title={title} as="tiles">
          {kinds.map((kind) => {
            const { label, hint, shortcut, ownKey, letter } = tools[kind];
            return (
              <CardTile
                key={kind}
                label={label}
                hint={hint}
                icon={glyphOf(kind)}
                shortcut={shortcut}
                name={ownKey === undefined ? label : `${label} (${ownKey})`}
                letter={letter}
                isSelected={chosen === kind && !isSuspended}
                onPress={() => {
                  choose(kind);
                }}
              />
            );
          })}
        </CardSection>
      ))}
      <CardSection title={t('types.title')}>
        {ownTypes.map((type) => (
          <CardRow
            key={type.id}
            label={type.name}
            description={type.meaning}
            icon={
              <span className={styles['picture']}>
                <TypePicture type={type} />
              </span>
            }
            onPress={() => {
              session.drawType(type);
              map.focus();
            }}
          />
        ))}
        <CardRow
          label={t('types.new')}
          icon={PLUS}
          onPress={() => {
            session.store.setState({ typeInHand: 'new' });
          }}
        />
      </CardSection>
    </>
  );
}

const PLUS = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 5v14M5 12h14" />
  </svg>
);

function TypePicture({ type }: { readonly type: OwnType }) {
  const { kind, look, paint, marker } = type;
  if (marker !== null) return <MarkerPicture icon={marker.icon} paint={paint} />;
  if (hasFill(kind) && look.fill !== 'none') return <FillPicture fill={look.fill} paint={paint} />;
  return <LinePicture look={look} paint={paint} />;
}
