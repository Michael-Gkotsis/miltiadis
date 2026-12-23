import type { FC } from 'react';
import { MapContextMenu } from './map-context-menu.tsx';
import type { MapPartProps } from './part-props.ts';

/** The tools of the map (M1 plan 8), at its top left, and the menu of a place. */
export const ToolRail: FC<MapPartProps> = ({ map, api }) => <MapContextMenu map={map} api={api} />;
