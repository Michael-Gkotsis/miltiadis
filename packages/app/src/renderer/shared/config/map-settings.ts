/**
 * How positions and bearings read on the map: the coordinate reference system, the digits of a reference, the
 * north that bearings count from, the radii of range rings and how high the 3D map shows the hills (M1 plan
 * 3.8, 8; STD-REACT-04).
 *
 * @remarks
 * Owns: the one read of each of these settings and following their changes. `system` is the one place
 * that names the reference system for the readout, go-to, copy, the grid lines and grid bearings.
 * Does not own: the storage (main, over `shared/api`) or the text of a position (`shared/lib`).
 * Runs in: Electron renderer.
 *
 * A value is never set here ahead of main: `setSystem`, `setBearing`, `setRadii`, `setReliefTimes` and `setHasObjects` write, and
 * `settings:changed` brings the value back.
 */
import type { ReferenceSystemId, Settings, SettingValue } from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';

export type BearingReference = SettingValue<'map.bearing.reference'>;

export interface MapSettings {
  readonly system: ReferenceSystemId;
  readonly digits: SettingValue<'map.mgrs.digits'>;
  readonly bearing: BearingReference;
  /** The radii that range rings are put with. */
  readonly radiiM: readonly number[];
  /** How many times their height the hills of the 3D map are shown. */
  readonly reliefTimes: SettingValue<'map.relief.times'>;
  /** Whether the 3D map shows buildings and trees. */
  readonly hasObjects: boolean;
}

export interface MapSettingsStore {
  /** The defaults until the stored values have been read. */
  readonly store: StoreApi<MapSettings>;
  readonly setSystem: (system: ReferenceSystemId) => void;
  readonly setBearing: (bearing: BearingReference) => void;
  readonly setRadii: (radiiM: number[]) => void;
  readonly setReliefTimes: (times: SettingValue<'map.relief.times'>) => void;
  readonly setHasObjects: (hasObjects: boolean) => void;
}

const stores = new WeakMap<Settings, MapSettingsStore>();

function create(settings: Settings): MapSettingsStore {
  const store = createStore<MapSettings>()(() => ({
    system: 'wgs84-mgrs',
    digits: 5,
    bearing: 'grid',
    radiiM: [300, 600],
    reliefTimes: 1,
    hasObjects: true,
  }));
  const readSystem = async (): Promise<void> => {
    const stored = await settings.get('map.reference.system');
    if (stored.ok) store.setState({ system: stored.value });
  };
  const readDigits = async (): Promise<void> => {
    const stored = await settings.get('map.mgrs.digits');
    if (stored.ok) store.setState({ digits: stored.value });
  };
  const readBearing = async (): Promise<void> => {
    const stored = await settings.get('map.bearing.reference');
    if (stored.ok) store.setState({ bearing: stored.value });
  };
  const readRadii = async (): Promise<void> => {
    const stored = await settings.get('map.rings.radiiM');
    if (stored.ok) store.setState({ radiiM: stored.value });
  };
  const readRelief = async (): Promise<void> => {
    const stored = await settings.get('map.relief.times');
    if (stored.ok) store.setState({ reliefTimes: stored.value });
  };
  const readObjects = async (): Promise<void> => {
    const stored = await settings.get('map.relief.objects');
    if (stored.ok) store.setState({ hasObjects: stored.value });
  };
  settings.subscribe((key) => {
    if (key === 'map.reference.system') void readSystem();
    if (key === 'map.mgrs.digits') void readDigits();
    if (key === 'map.bearing.reference') void readBearing();
    if (key === 'map.rings.radiiM') void readRadii();
    if (key === 'map.relief.times') void readRelief();
    if (key === 'map.relief.objects') void readObjects();
  });
  void readSystem();
  void readDigits();
  void readBearing();
  void readRadii();
  void readRelief();
  void readObjects();
  return {
    store,
    setSystem(system) {
      void settings.set('map.reference.system', system);
    },
    setBearing(bearing) {
      void settings.set('map.bearing.reference', bearing);
    },
    setRadii(radiiM) {
      void settings.set('map.rings.radiiM', radiiM);
    },
    setReliefTimes(times) {
      void settings.set('map.relief.times', times);
    },
    setHasObjects(hasObjects) {
      void settings.set('map.relief.objects', hasObjects);
    },
  };
}

/** The one store over `settings`, made at the first call. */
export function mapSettingsOf(settings: Settings): MapSettingsStore {
  let found = stores.get(settings);
  if (found === undefined) {
    found = create(settings);
    stores.set(settings, found);
  }
  return found;
}
