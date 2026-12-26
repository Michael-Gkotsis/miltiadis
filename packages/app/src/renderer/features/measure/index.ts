/**
 * Measuring and drawing on the map (M1 plan 2.5, 8; ADR-0074).
 *
 * @remarks
 * Owns: the public API of the `measure` slice: the tools, the list of drawings and the session that both
 * work on, the card "What it means", and the items that drawings add to the menu of the map.
 * Does not own: where they stand (`widgets/`) or the map (`shared/map-adapter`).
 * Runs in: Electron renderer.
 */
export { createDrawingExchange, type DrawingExchange } from './model/exchange.ts';
export { DRAWINGS_PART } from './model/drawings-part.ts';
export { measureSessionOf, type MeasureSession } from './model/measure-session.ts';
export { idOfChosen, type Rise } from './model/measure-state.ts';
export type { DrawnGround } from './ui/use-drawn-ground.ts';
export { drawnThings, placeOnLine, type DrawnThing } from './model/scene.ts';
export { FILES } from './lib/paints.ts';
export { drawingsAt, followDrawings } from './model/follow-drawings.ts';
export { ChosenDrawing } from './ui/chosen-drawing.tsx';
export { SeveralLook } from './ui/several-look.tsx';
export { bringDrawing, useDrawingRows, type DrawingRows } from './ui/use-drawing-rows.tsx';
export { canFinish } from './model/tool-machine.ts';
export { useDistances, type DrawnDistance } from './ui/use-distances.ts';
export { useMeasureMenu } from './ui/use-measure-menu.ts';
export { MeaningCard, type MeaningCardProps } from './ui/meaning-card.tsx';
export { MeasureTools, type MeasureToolsProps } from './ui/measure-tools.tsx';
export { DrawTiles, type ToolTilesProps } from './ui/draw-tiles.tsx';
export { MeasureTiles } from './ui/measure-tiles.tsx';
export { useToolFace, type MeasureTool } from './ui/use-tool-face.tsx';
export { BringInWindow } from './ui/bring-in-window.tsx';
export { useExportItems } from './ui/use-export-items.ts';
