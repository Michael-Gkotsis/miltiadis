import type { ReactNode } from 'react';
import type { MeasureSession } from '../model/measure-session.ts';
import { useDrawTools } from './draw-tools.ts';
import { useMeasuringNames } from './measure-tiles.tsx';
import { glyphOf } from './tool-glyphs.tsx';

/** A tool for measuring or drawing. */
export type MeasureTool = ReturnType<MeasureSession['store']['getState']>['draft']['tool'];

/** Gives the name and the glyph of a tool, for whoever says which one is in hand. */
export function useToolFace(): (tool: MeasureTool) => {
  readonly label: string;
  readonly icon: ReactNode;
} {
  const measuring = useMeasuringNames();
  const drawing = useDrawTools();
  return (tool) => ({
    label:
      tool in measuring
        ? measuring[tool as keyof typeof measuring]
        : drawing[tool as keyof typeof drawing].label,
    icon: glyphOf(tool),
  });
}
