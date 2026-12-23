/**
 * How positions and bearings read on the map: the reference system, the digits of an MGRS reference
 * and the north that bearings count from (M1 plan 3.8, 8; STD-REACT-04).
 *
 * @remarks
 * Owns: the one read of each of these settings, following their changes, and the id of the
 * reference system that the readout, go-to and copy use.
 * Does not own: the storage (main, over `shared/api`) or the text of a position (`shared/lib`).
 * Runs in: Electron renderer.
 *
 * A value is never set here ahead of main: `setBearing` writes, and `settings:changed` brings it back.
 */
import type { ReferenceSystemId, Settings, SettingValue } from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';

export type BearingReference = SettingValue<'map.bearing.reference'>;

export interface MapSettings {
  /** The one place that names the system; the choice of another arrives with M01-T39. */
  readonly system: ReferenceSystemId;
  readonly digits: SettingValue<'map.mgrs.digits'>;
  readonly bearing: BearingReference;
}

export interface MapSettingsStore {
  /** The defaults until the stored values have been read. */
  readonly store: StoreApi<MapSettings>;
  readonly setBearing: (bearing: BearingReference) => void;
}

const stores = new WeakMap<Settings, MapSettingsStore>();

function create(settings: Settings): MapSettingsStore {
  const store = createStore<MapSettings>()(() => ({
    system: 'wgs84-mgrs',
    digits: 5,
    bearing: 'grid',
  }));
  const readDigits = async (): Promise<void> => {
    const stored = await settings.get('map.mgrs.digits');
    if (stored.ok) store.setState({ digits: stored.value });
  };
  const readBearing = async (): Promise<void> => {
    const stored = await settings.get('map.bearing.reference');
    if (stored.ok) store.setState({ bearing: stored.value });
  };
  settings.subscribe((key) => {
    if (key === 'map.mgrs.digits') void readDigits();
    if (key === 'map.bearing.reference') void readBearing();
  });
  void readDigits();
  void readBearing();
  return {
    store,
    setBearing(bearing) {
      void settings.set('map.bearing.reference', bearing);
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
