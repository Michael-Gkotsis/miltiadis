import type { ReactNode } from 'react';
import type { MeasureSession } from '../model/measure-session.ts';
import type { OwnType } from '../model/own-types.ts';
import { useDrawTools } from './draw-tools.ts';
import { useMeasuringNames } from './measure-tiles.tsx';
import { glyphOf } from './tool-glyphs.tsx';

/** A tool for measuring or drawing. */
export type MeasureTool = ReturnType<MeasureSession['store']['getState']>['draft']['tool'];

/** Gives the name and the glyph of a tool, or of a type of the planner's own that it draws, for whoever says which one is in hand. */
export function useToolFace(): (
  tool: MeasureTool,
  type?: OwnType,
) => {
  readonly label: string;
  readonly icon: ReactNode;
} {
  const measuring = useMeasuringNames();
  const drawing = useDrawTools();
  return (tool, type) => ({
    label:
      type?.name ??
      (tool in measuring
        ? measuring[tool as keyof typeof measuring]
        : drawing[tool as keyof typeof drawing].label),
    icon: glyphOf(tool),
  });
}
