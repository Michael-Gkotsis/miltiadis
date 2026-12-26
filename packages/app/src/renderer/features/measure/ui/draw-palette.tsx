/**
 * The drawing tools: a button of the rail and the card that it opens (ADR-0074).
 *
 * @remarks
 * Owns: which tools the card offers and in what order, and the planner's own types under them.
 * Does not own: the names of the tools (`draw-tools.ts`), what a tool does (`../model`) or the measuring tools
 * (`measure-tools.tsx`).
 * Runs in: Electron renderer.
 */
import { useEffect, useRef, useSyncExternalStore, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from 'react-aria-components/Button';
import { useKeyOf } from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { Button as PlainButton, IconButton, Toolbar, Tooltip } from '@/shared/ui/index.ts';
import { hasFill, MEASURE_KINDS } from '../model/kinds.ts';
import type { MeasureSession } from '../model/measure-session.ts';
import type { OwnType } from '../model/own-types.ts';
import styles from './draw-palette.module.css';
import { kindOnKey, useDrawTools, type DrawKind } from './draw-tools.ts';
import { FillPicture, LinePicture } from './look-picture.tsx';
import { MarkerPicture } from './marker-picture.tsx';
import { GLYPHS, PENCIL } from './tool-glyphs.tsx';

interface DrawPaletteProps {
  readonly map: MapAdapter;
  readonly session: MeasureSession;
}

/** The button: lit, with the glyph of the tool, while one of the drawing tools is in hand. */
export function DrawButton({ session }: Pick<DrawPaletteProps, 'session'>) {
  const { t } = useTranslation('drawing');
  const keyOf = useKeyOf();
  const { subscribe, getState } = session.store;
  const isOpen = useSyncExternalStore(subscribe, () => getState().isPaletteOpen);
  const tool = useSyncExternalStore(subscribe, () => {
    const { draft, isSuspended } = getState();
    // A text is chosen in the card too.
    const isOnRail = MEASURE_KINDS.some((each) => each !== 'text' && each === draft.tool);
    return isSuspended || isOnRail || draft.tool === 'select' ? null : draft.tool;
  });
  return (
    <Toolbar label={t('palette.label')} orientation="vertical">
      <IconButton
        label={t('palette.button')}
        shortcut={keyOf('draw')}
        hint={t('palette.hint')}
        icon={
          <svg viewBox="0 0 24 24" aria-hidden="true">
            {tool === null ? PENCIL : GLYPHS[tool]}
          </svg>
        }
        isSelected={isOpen || tool !== null}
        onPress={() => {
          session.store.setState({ isPaletteOpen: !isOpen });
        }}
      />
    </Toolbar>
  );
}

/** The card with the tools, beside the rail until one is chosen: the map is then free again. */
export function DrawPalette(props: DrawPaletteProps) {
  const { subscribe, getState } = props.session.store;
  const isOpen = useSyncExternalStore(subscribe, () => getState().isPaletteOpen);
  return isOpen ? <OpenPalette {...props} /> : null;
}

function OpenPalette({ map, session }: DrawPaletteProps) {
  const { t } = useTranslation('drawing');
  const tools = useDrawTools();
  const { subscribe, getState } = session.store;
  const card = useRef<HTMLElement>(null);
  // Who works by keys goes on in the card.
  useEffect(() => {
    card.current?.querySelector('button')?.focus();
  }, []);
  const chosen = useSyncExternalStore(subscribe, () => getState().draft.tool);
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
    session.store.setState({ isPaletteOpen: false });
    session.send({ type: 'choose', tool: kind }, false);
    map.focus();
  };
  /** The second letter, after the one that opened the card. */
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.altKey || event.shiftKey || event.metaKey || event.repeat) return;
    const kind = kindOnKey(event.code);
    if (kind === undefined || tools[kind].letter === undefined) return;
    event.preventDefault();
    choose(kind);
  };
  return (
    <section
      ref={card}
      className={styles['palette']}
      aria-label={t('palette.label')}
      onKeyDown={onKeyDown}
    >
      {groups.map(({ title, kinds }) => (
        <div key={kinds[0]} role="group" aria-label={title}>
          <h3 className={styles['title']}>{title}</h3>
          <div className={styles['tools']}>
            {kinds.map((kind) => {
              const { label, hint, shortcut, ownKey, letter } = tools[kind];
              return (
                <Tooltip
                  key={kind}
                  text={label}
                  hint={hint}
                  {...(shortcut === undefined ? {} : { shortcut })}
                >
                  {(describedBy) => (
                    <Button
                      aria-label={ownKey === undefined ? label : `${label} (${ownKey})`}
                      {...(letter === undefined ? {} : { 'data-key': letter })}
                      {...(describedBy === undefined ? {} : { 'aria-describedby': describedBy })}
                      aria-current={chosen === kind}
                      className={styles['tool'] ?? ''}
                      onPress={() => {
                        choose(kind);
                      }}
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        {GLYPHS[kind]}
                      </svg>
                      {label}
                    </Button>
                  )}
                </Tooltip>
              );
            })}
          </div>
        </div>
      ))}
      <div role="group" aria-label={t('types.title')}>
        <h3 className={styles['title']}>{t('types.title')}</h3>
        {ownTypes.map((type) => (
          <Button
            key={type.id}
            className={styles['type'] ?? ''}
            onPress={() => {
              session.drawType(type);
              map.focus();
            }}
          >
            <TypePicture type={type} />
            <span>
              <span className={styles['typeName']}>{type.name}</span>
              <span className={styles['typeMeaning']}>{type.meaning}</span>
            </span>
          </Button>
        ))}
        <PlainButton
          onPress={() => {
            session.store.setState({ typeInHand: 'new', isPaletteOpen: false });
          }}
        >
          {t('types.new')}
        </PlainButton>
      </div>
    </section>
  );
}

function TypePicture({ type }: { readonly type: OwnType }) {
  const { kind, look, paint, marker } = type;
  if (marker !== null) return <MarkerPicture icon={marker.icon} paint={paint} />;
  if (hasFill(kind) && look.fill !== 'none') return <FillPicture fill={look.fill} paint={paint} />;
  return <LinePicture look={look} paint={paint} />;
}
