import { LAYER_GROUP_IDS, type LayerGroupId } from '@miltiadis/domain';
import { createMemorySettings } from '@miltiadis/domain/testing';
import { expect, test, vi } from 'vitest';
import { createLayerStore } from './layer-store.ts';

/** A map that records what it is told about its groups. */
function fakeMap() {
  const shown = new Map<LayerGroupId, boolean>();
  return {
    shown,
    setGroupVisible: (group: LayerGroupId, visible: boolean) => shown.set(group, visible),
  };
}

test(
  'the choice of layers is read from the settings, drawn on the map and kept for the next start',
  { tags: ['hot:view'] },
  async () => {
    const settings = createMemorySettings({ 'map.layers.visible': { contours: false } });
    const map = fakeMap();
    const layers = createLayerStore(settings);
    const stop = layers.follow(map);

    // Nothing is drawn or switched before the stored choice is known.
    expect.soft(map.shown.size).toBe(0);
    await vi.waitFor(() => {
      expect(layers.store.getState().visible).not.toBeNull();
    });
    expect.soft([...map.shown.keys()]).toEqual([...LAYER_GROUP_IDS]);
    expect.soft(map.shown.get('contours')).toBe(false);
    // A group that is not named is shown.
    expect.soft(map.shown.get('hillshade')).toBe(true);

    // Two changes, one straight after the other: neither loses the other.
    layers.set('hillshade', false);
    layers.set('contours', true);
    expect.soft(map.shown.get('hillshade')).toBe(false);
    expect.soft(map.shown.get('contours')).toBe(true);
    await vi.waitFor(async () => {
      expect(await settings.get('map.layers.visible')).toEqual({
        ok: true,
        value: { contours: true, hillshade: false },
      });
    });

    // A section is hidden as one, and shown again as it was: without the group that was off.
    layers.setSection('ground', false);
    expect.soft(map.shown.get('contours')).toBe(false);
    expect.soft(map.shown.get('roads')).toBe(true);
    layers.setSection('ground', true);
    expect.soft(map.shown.get('contours')).toBe(true);
    expect.soft(map.shown.get('hillshade')).toBe(false);
    layers.setSection('names', false);

    // A later map and a later start have the same choice.
    stop();
    layers.set('hillshade', true);
    expect.soft(map.shown.get('hillshade')).toBe(false);
    const later = fakeMap();
    createLayerStore(settings).follow(later);
    await vi.waitFor(() => {
      expect(later.shown.get('hillshade')).toBe(true);
    });
    expect.soft(later.shown.get('labels')).toBe(false);
  },
);

test(
  'a photo is shown without contours, and the choice of layers comes back without it',
  { tags: ['hot:view'] },
  async () => {
    const settings = createMemorySettings({ 'map.layers.visible': { water: false } });
    const layers = createLayerStore(settings);
    const { shown, ...map } = fakeMap();
    layers.follow(map);
    const off = () => [...shown].filter(([, isShown]) => !isShown).map(([group]) => group);
    // The pack may be open before the stored choice is read.
    layers.setHasPhoto(true);
    await vi.waitFor(() => {
      expect(off().sort()).toEqual(['contours', 'water']);
    });

    // They are laid over the photo by hand, which changes nothing for the map without the photo.
    layers.set('contours', true);
    expect.soft(off()).toEqual(['water']);
    layers.set('imagery', false);
    expect.soft(off().sort()).toEqual(['imagery', 'water']);
    layers.set('imagery', true);
    expect.soft(off().sort()).toEqual(['contours', 'water']);

    // A pack without a photo has its layers, although the switch of the photo is on.
    layers.setHasPhoto(false);
    expect.soft(off()).toEqual(['water']);
    await vi.waitFor(async () => {
      const value = { water: false, imagery: true };
      expect(await settings.get('map.layers.visible')).toEqual({ ok: true, value });
    });
  },
);
