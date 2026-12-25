/**
 * The drawing tools: a button of the rail and the card that it opens (ADR-0074).
 *
 * @remarks
 * Owns: which tools the card offers and in what order, their names and what each is for.
 * Does not own: what a tool does (`../model`) or the measuring tools (`measure-tools.tsx`).
 * Runs in: Electron renderer.
 */
import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from 'react-aria-components/Button';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { IconButton, Toolbar, Tooltip } from '@/shared/ui/index.ts';
import { MEASURE_KINDS, type MeasureKind } from '../model/kinds.ts';
import type { MeasureSession } from '../model/measure-session.ts';
import styles from './draw-palette.module.css';
import { GLYPHS, PENCIL } from './tool-glyphs.tsx';

/** A text is a measuring tool of the rail too, which has a key of its own. */
type DrawKind = Exclude<MeasureKind, 'distance' | 'bearing' | 'area' | 'rings'>;

interface DrawTool {
  readonly label: string;
  readonly hint: string;
  readonly shortcut?: string;
}

function useDrawTools(): Readonly<Record<DrawKind, DrawTool>> {
  const { t } = useTranslation('drawing');
  const { t: measureT } = useTranslation('measure');
  return {
    line: { label: t('tools.line'), hint: t('hints.line') },
    freehand: {
      label: t('tools.freehand'),
      hint: t('hints.freehand'),
      shortcut: t('keys.freehand'),
    },
    arrow: { label: t('tools.arrow'), hint: t('hints.arrow') },
    corridor: { label: t('tools.corridor'), hint: t('hints.corridor') },
    closed: { label: t('tools.closed'), hint: t('hints.closed') },
    'free-area': { label: t('tools.freeArea'), hint: t('hints.freeArea') },
    rectangle: { label: t('tools.rectangle'), hint: t('hints.rectangle') },
    circle: { label: t('tools.circle'), hint: t('hints.circle') },
    ellipse: { label: t('tools.ellipse'), hint: t('hints.ellipse') },
    sector: { label: t('tools.sector'), hint: t('hints.sector') },
    'wide-arrow': { label: t('tools.wideArrow'), hint: t('hints.wideArrow') },
    marker: { label: t('tools.marker'), hint: t('hints.marker'), shortcut: t('keys.marker') },
    text: { label: t('tools.text'), hint: t('hints.text'), shortcut: measureT('keys.text') },
    note: { label: t('tools.note'), hint: t('hints.note') },
  };
}

interface DrawPaletteProps {
  readonly map: MapAdapter;
  readonly session: MeasureSession;
}

/** The button: lit, with the glyph of the tool, while one of the drawing tools is in hand. */
export function DrawButton({ session }: Pick<DrawPaletteProps, 'session'>) {
  const { t } = useTranslation('drawing');
  const { subscribe, getState } = session.store;
  const isOpen = useSyncExternalStore(subscribe, () => getState().isPaletteOpen);
  const tool = useSyncExternalStore(subscribe, () => {
    const { draft, isSuspended } = getState();
    const isMeasuring = MEASURE_KINDS.some((each) => each === draft.tool);
    return isSuspended || isMeasuring || draft.tool === 'select' ? null : draft.tool;
  });
  return (
    <Toolbar label={t('palette.label')} orientation="vertical">
      <IconButton
        label={t('palette.button')}
        shortcut={t('keys.draw')}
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
export function DrawPalette({ map, session }: DrawPaletteProps) {
  const { t } = useTranslation('drawing');
  const tools = useDrawTools();
  const { subscribe, getState } = session.store;
  const isOpen = useSyncExternalStore(subscribe, () => getState().isPaletteOpen);
  const chosen = useSyncExternalStore(subscribe, () => getState().draft.tool);
  if (!isOpen) return null;
  const groups: readonly { readonly title: string; readonly kinds: readonly DrawKind[] }[] = [
    { title: t('palette.lines'), kinds: ['line', 'freehand', 'arrow', 'corridor'] },
    {
      title: t('palette.areas'),
      kinds: ['closed', 'free-area', 'rectangle', 'circle', 'ellipse', 'sector', 'wide-arrow'],
    },
    { title: t('palette.places'), kinds: ['marker', 'text', 'note'] },
  ];
  return (
    <section className={styles['palette']} aria-label={t('palette.label')}>
      {groups.map(({ title, kinds }) => (
        <div key={title} role="group" aria-label={title}>
          <h3 className={styles['title']}>{title}</h3>
          <div className={styles['tools']}>
            {kinds.map((kind) => {
              const { label, hint, shortcut } = tools[kind];
              return (
                <Tooltip
                  key={kind}
                  text={label}
                  hint={hint}
                  {...(shortcut === undefined ? {} : { shortcut })}
                >
                  {(describedBy) => (
                    <Button
                      aria-label={shortcut === undefined ? label : `${label} (${shortcut})`}
                      {...(describedBy === undefined ? {} : { 'aria-describedby': describedBy })}
                      aria-current={chosen === kind}
                      className={styles['tool'] ?? ''}
                      onPress={() => {
                        session.store.setState({ isPaletteOpen: false });
                        session.send({ type: 'choose', tool: kind }, false);
                        map.focus();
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
    </section>
  );
}
