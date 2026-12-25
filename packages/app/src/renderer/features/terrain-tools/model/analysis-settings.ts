/**
 * What the terrain tools reckon with: heights of eye and target, range, what blocks (M2 plan 3.10, 8).
 *
 * @remarks
 * Owns: reading the `analysis.*` settings once and writing each change.
 * Does not own: their schemas and defaults (`@miltiadis/domain`).
 * Runs in: Electron renderer. This is the one writer of these settings.
 */
import { SettingDefaults, type Settings, type SettingValue } from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';

export type AnalysisSettings = SettingValue<'analysis.heights'> &
  SettingValue<'analysis.viewshed'> & {
    readonly isCurved: SettingValue<'analysis.curvature'>;
    readonly isExact: SettingValue<'analysis.exactCells'>;
  };

export interface AnalysisSettingsStore {
  readonly store: StoreApi<AnalysisSettings>;
  readonly change: (to: Partial<AnalysisSettings>) => void;
}

export function createAnalysisSettings(settings: Settings): AnalysisSettingsStore {
  const store = createStore<AnalysisSettings>()(() => ({
    ...SettingDefaults['analysis.heights'],
    ...SettingDefaults['analysis.viewshed'],
    isCurved: SettingDefaults['analysis.curvature'],
    isExact: SettingDefaults['analysis.exactCells'],
  }));
  const read = async (): Promise<void> => {
    const [heights, viewshed, curvature, exactCells] = await Promise.all([
      settings.get('analysis.heights'),
      settings.get('analysis.viewshed'),
      settings.get('analysis.curvature'),
      settings.get('analysis.exactCells'),
    ]);
    store.setState({
      ...(heights.ok ? heights.value : {}),
      ...(viewshed.ok ? viewshed.value : {}),
      ...(curvature.ok ? { isCurved: curvature.value } : {}),
      ...(exactCells.ok ? { isExact: exactCells.value } : {}),
    });
  };
  void read();
  return {
    store,
    change(to) {
      store.setState(to);
      const { observerMm, targetMm, radiusM, showDeadGround, blockMode, isCurved, isExact } =
        store.getState();
      if ('observerMm' in to || 'targetMm' in to) {
        void settings.set('analysis.heights', { observerMm, targetMm });
      }
      if ('radiusM' in to || 'showDeadGround' in to || 'blockMode' in to) {
        void settings.set('analysis.viewshed', { radiusM, showDeadGround, blockMode });
      }
      if ('isExact' in to) void settings.set('analysis.exactCells', isExact);
      if ('isCurved' in to) void settings.set('analysis.curvature', isCurved);
    },
  };
}
