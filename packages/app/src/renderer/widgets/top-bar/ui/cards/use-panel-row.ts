import { panelsOf, type PanelId } from '@/shared/config/index.ts';
import type { Api } from '@/shared/api/index.ts';
import { useCommandOf, type CommandProps } from '@/shared/lib/index.ts';

const COMMANDS = {
  drawings: 'drawingsPanel',
  layers: 'layersPanel',
  pack: 'packPanel',
  views: 'viewsPanel',
} as const satisfies Readonly<Record<PanelId, string>>;

/** Gives a row what opens a list at the left; unlike the key it never closes the one that is open. */
export function usePanelRow({ settings }: Pick<Api, 'settings'>): (panel: PanelId) => CommandProps {
  const commandOf = useCommandOf();
  return (panel) => ({
    ...commandOf(COMMANDS[panel]),
    onPress: () => {
      panelsOf(settings).show(panel);
    },
  });
}
