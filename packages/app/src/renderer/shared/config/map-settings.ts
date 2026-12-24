/**
 * How positions and bearings read on the map: the coordinate reference system, the digits of a reference,
 * the north that bearings count from and the radii of range rings (M1 plan 3.8, 8; STD-REACT-04).
 *
 * @remarks
 * Owns: the one read of each of these settings and following their changes. `system` is the one place
 * that names the reference system for the readout, go-to, copy, the grid lines and grid bearings.
 * Does not own: the storage (main, over `shared/api`) or the text of a position (`shared/lib`).
 * Runs in: Electron renderer.
 *
 * A value is never set here ahead of main: `setSystem`, `setBearing` and `setRadii` write, and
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
}

export interface MapSettingsStore {
  /** The defaults until the stored values have been read. */
  readonly store: StoreApi<MapSettings>;
  readonly setSystem: (system: ReferenceSystemId) => void;
  readonly setBearing: (bearing: BearingReference) => void;
  readonly setRadii: (radiiM: number[]) => void;
}

const stores = new WeakMap<Settings, MapSettingsStore>();

function create(settings: Settings): MapSettingsStore {
  const store = createStore<MapSettings>()(() => ({
    system: 'wgs84-mgrs',
    digits: 5,
    bearing: 'grid',
    radiiM: [300, 600],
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
  settings.subscribe((key) => {
    if (key === 'map.reference.system') void readSystem();
    if (key === 'map.mgrs.digits') void readDigits();
    if (key === 'map.bearing.reference') void readBearing();
    if (key === 'map.rings.radiiM') void readRadii();
  });
  void readSystem();
  void readDigits();
  void readBearing();
  void readRadii();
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
