import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import type { Api } from '@/shared/api/index.ts';
import type { PackStore } from '@/entities/terrain-pack/index.ts';
import type { MapSheets, Placing } from '@/features/map-sheets/index.ts';
import { ViewsPart, type NamedViews } from '@/features/named-views/index.ts';
import { PANEL_BUTTON, useKeyOf } from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import {
  CLOSE_GLYPH,
  IconButton,
  SplitEdge,
  TabRow,
  VisuallyHidden,
  watchSize,
} from '@/shared/ui/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import { panelsOf, LEAST_WIDTH_PX, type PanelId } from '@/shared/config/index.ts';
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

/** The panel at the left of the map: one of the four lists, or nothing but the edge that pulls it out. */
export function SidePanel(props: SidePanelProps) {
  const { map, packs, terrain, views, sheets, placing, api } = props;
  const { t } = useTranslation('side-panel');
  const keyOf = useKeyOf();
  const panels = panelsOf(api.settings);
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
  // Whoever is inside goes back to the button in the bar, or the focus would be nowhere.
  const leave = (): void => {
    if (element.current?.contains(document.activeElement) === true)
      document.getElementById(PANEL_BUTTON)?.focus();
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
      <div
        ref={element}
        className={styles['panels']}
        style={style}
        {...(open === null ? {} : { 'data-open': true })}
      >
        {/* Over all four, so that the tab that was pressed keeps the focus while its list comes. */}
        {open !== null && (
          <header className={styles['header']}>
            <TabRow
              label={t('tabs')}
              items={SHOWN.map((each) => ({
                id: each,
                label: names[each],
                shortcut: keyOf(PANEL_KEYS[each]),
              }))}
              selected={open}
              onSelect={panels.show}
            />
            <IconButton
              label={t('close')}
              words=""
              shortcut={keyOf('sidePanel')}
              icon={CLOSE_GLYPH}
              onPress={() => {
                leave();
                panels.close();
              }}
            />
          </header>
        )}
        {SHOWN.map((id) => (
          <section key={id} className={styles['panel']} aria-label={names[id]} hidden={id !== open}>
            <h2 className={styles['name']}>
              <VisuallyHidden>{names[id]}</VisuallyHidden>
            </h2>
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
