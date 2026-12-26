import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from 'react';
import { useTranslation } from 'react-i18next';
import type { Api } from '@/shared/api/index.ts';
import type { PackStore } from '@/entities/terrain-pack/index.ts';
import type { MapSheets, Placing } from '@/features/map-sheets/index.ts';
import { ViewsPart, type NamedViews } from '@/features/named-views/index.ts';
import { useKeyOf } from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { CLOSE_GLYPH, IconButton, IconStrip, SplitEdge, watchSize } from '@/shared/ui/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import { createPanelStore, LEAST_WIDTH_PX, type PanelId } from '../model/panel-store.ts';
import { DrawingsPart } from './drawings-part.tsx';
import { LayersPart } from './layers-part.tsx';
import { PackPart, type PackPartProps } from './pack-part.tsx';
import { PANEL_KEYS, usePanelKeys } from './use-panel-keys.ts';
import styles from './side-panel.module.css';

export interface SidePanelProps {
  /** `null` while the map is loading. */
  readonly map: MapAdapter | null;
  readonly packs: PackStore;
  readonly terrain: TerrainClient;
  /** The views with a name; their document is the project that holds the groups as well. */
  readonly views: NamedViews;
  /** The map sheets over the pack, and the window that makes one. */
  readonly sheets: MapSheets;
  readonly placing: Placing;
  readonly api: Pick<Api, 'settings' | 'export'> & PackPartProps['api'];
}

const glyph = (path: string) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={path} />
  </svg>
);
const GLYPHS = {
  // A list, not the pencil of the Draw tool: the strip and the rail can stand side by side.
  drawings: glyph('M4 4.5h5v5H4zM4 14.5h5v5H4zM13 7h7M13 17h7'),
  layers: glyph('M12 3l9 5-9 5-9-5zM3 13l9 5 9-5'),
  views: glyph('M7 4h10v16l-5-4-5 4z'),
  pack: glyph('M9 5L3.5 7v12L9 17l6 2 5.5-2V5L15 7 9 5zM9 5v12M15 7v12'),
};
const SHOWN: readonly PanelId[] = ['drawings', 'layers', 'pack', 'views'];

/** The width that `element` has now, in CSS pixels; 0 while it is closed. */
function useWidth() {
  const element = useRef<HTMLDivElement>(null);
  const [widthPx, setWidthPx] = useState(0);
  useEffect(() => {
    if (element.current === null) return undefined;
    const box = element.current;
    return watchSize(box, () => {
      setWidthPx(box.offsetWidth);
    });
  }, []);
  return { element, widthPx };
}

/** The icon strip at the left edge of the workspace and the panel that its icons open and close. */
export function SidePanel(props: SidePanelProps) {
  const { map, packs, terrain, views, sheets, placing, api } = props;
  const { t } = useTranslation('side-panel');
  const keyOf = useKeyOf();
  const base = useId();
  const [panels] = useState(() => createPanelStore(api.settings));
  const { state } = useSyncExternalStore(panels.store.subscribe, panels.store.getState);
  const [showPack] = useState(() => () => {
    panels.show('pack');
  });
  const { element, widthPx } = useWidth();
  const names = {
    drawings: t('drawings'),
    layers: t('layers'),
    pack: t('pack'),
    views: t('views'),
  };
  const open = state?.isOpen === true ? state.panel : null;
  const elementId = (id: PanelId): string => `${base}-${id}`;
  // Whoever is inside goes back to the icon, or the focus would be nowhere.
  const leave = (): void => {
    if (open !== null && element.current?.contains(document.activeElement) === true)
      document.getElementById(elementId(open))?.focus();
  };
  usePanelKeys(panels, leave);
  const width = state?.widthPx ?? null;
  const style = (
    width === null ? {} : { '--side-panel-width': `${String(width)}px` }
  ) as CSSProperties;

  /** A closed panel has nothing on the page; two of them still do their work for the map. */
  const partOf = (id: PanelId) => {
    const isOpen = open === id;
    switch (id) {
      case 'drawings':
        return (
          map !== null && (
            <DrawingsPart
              map={map}
              packs={packs}
              terrain={terrain}
              api={api}
              panels={panels}
              isOpen={isOpen}
              document={views.document}
              folded={state?.folded ?? []}
            />
          )
        );
      case 'layers':
        return (
          <LayersPart
            map={map}
            packs={packs}
            terrain={terrain}
            api={api}
            panels={panels}
            isOpen={isOpen}
            sheets={sheets}
            placing={placing}
            folded={state?.folded ?? []}
          />
        );
      case 'pack':
        return (
          <PackPart
            map={map}
            packs={packs}
            terrain={terrain}
            api={api}
            isOpen={isOpen}
            onWork={showPack}
          />
        );
      case 'views':
        return <ViewsPart views={views} isOpen={isOpen} />;
    }
  };

  return (
    <div className={styles['side']}>
      <IconStrip
        label={t('strip')}
        items={SHOWN.map((id) => ({
          id,
          label: names[id],
          icon: GLYPHS[id],
          shortcut: keyOf(PANEL_KEYS[id]),
        }))}
        selected={open}
        onPress={panels.press}
        elementId={elementId}
      />
      <div ref={element} className={styles['panels']} style={style}>
        {SHOWN.map((id) => (
          <section
            key={id}
            className={styles['panel']}
            aria-labelledby={`${elementId(id)}-title`}
            hidden={id !== open}
          >
            {id === open && (
              <header className={styles['header']}>
                <h2 id={`${elementId(id)}-title`} className={styles['title']}>
                  {names[id]}
                </h2>
                <IconButton
                  label={t('close')}
                  words=""
                  shortcut={keyOf('sidePanel')}
                  icon={CLOSE_GLYPH}
                  onPress={() => {
                    panels.close();
                    document.getElementById(elementId(id))?.focus();
                  }}
                />
              </header>
            )}
            <div className={styles['body']} data-panel={id}>
              {partOf(id)}
            </div>
          </section>
        ))}
      </div>
      <SplitEdge
        label={t('width')}
        sizePx={widthPx}
        minPx={LEAST_WIDTH_PX}
        maxPx={window.innerWidth / 2}
        onChange={(next) => {
          panels.drag(next, window.innerWidth / 2);
        }}
        onReset={panels.resetWidth}
      />
    </div>
  );
}
