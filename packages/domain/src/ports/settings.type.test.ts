import { expectTypeOf, test } from 'vitest';
import type { Result } from '../core/result.ts';
import type { ReferenceSystemId } from '../geo/crs.ts';
import type { Settings, SettingsError } from './settings.ts';
import type { LayerGroupId, SettingKey, SettingValue } from '../schemas/settings.ts';

test('SettingValue and the Settings port follow the key', { tags: ['format'] }, () => {
  expectTypeOf<SettingValue<'ui.locale'>>().toEqualTypeOf<'en' | 'el'>();
  expectTypeOf<SettingValue<'dev.overlay.visible'>>().toEqualTypeOf<boolean>();
  expectTypeOf<SettingValue<'window.bounds'>>().toEqualTypeOf<{
    x: number;
    y: number;
    width: number;
    height: number;
    maximised: boolean;
  }>();
  expectTypeOf<SettingValue<'library.lastPack'>>().toEqualTypeOf<{
    uid: string;
    contentHash: string;
  } | null>();
  expectTypeOf<SettingValue<'map.layers.visible'>>().toEqualTypeOf<
    Partial<Record<LayerGroupId, boolean>>
  >();
  expectTypeOf<SettingValue<'map.reference.system'>>().toEqualTypeOf<ReferenceSystemId>();
  expectTypeOf<SettingValue<'map.mgrs.digits'>>().toEqualTypeOf<3 | 4 | 5>();
  expectTypeOf<SettingValue<'map.bearing.reference'>>().toEqualTypeOf<
    'grid' | 'true' | 'magnetic'
  >();
  expectTypeOf<SettingValue<'map.rings.radiiM'>>().toEqualTypeOf<number[]>();
  expectTypeOf<SettingKey>().toEqualTypeOf<
    | 'ui.locale'
    | 'ui.look'
    | 'dev.overlay.visible'
    | 'window.bounds'
    | 'library.lastPack'
    | 'map.layers.visible'
    | 'map.layers.hiddenSections'
    | 'ui.sidePanel'
    | 'map.reference.system'
    | 'map.mgrs.digits'
    | 'map.bearing.reference'
    | 'map.rings.radiiM'
    | 'map.relief.times'
    | 'map.packs.hidden'
    | 'map.relief.objects'
    | 'map.strengths'
    | 'keys.singleLetters'
    | 'keys.onButtons'
    | 'keys.own'
    | 'terrain.kernelSet'
    | 'terrain.memoryClass'
    | 'analysis.heights'
    | 'analysis.viewshed'
    | 'analysis.curvature'
    | 'analysis.exactCells'
    | 'diagnostics.captureKernelFaults'
  >();

  expectTypeOf<Settings['get']>().toBeCallableWith('ui.locale');
  expectTypeOf<ReturnType<Settings['get']>>().toEqualTypeOf<
    Promise<Result<SettingValue<SettingKey>, SettingsError>>
  >();
  // @ts-expect-error 'fr' is not a locale
  expectTypeOf<Settings['set']>().toBeCallableWith('ui.locale', 'fr');
  // @ts-expect-error a boolean setting takes no text
  expectTypeOf<Settings['set']>().toBeCallableWith('dev.overlay.visible', 'yes');
});
