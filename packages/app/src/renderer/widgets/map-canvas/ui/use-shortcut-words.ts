/**
 * What each shortcut is called, for the list of keys and for the search box (ADR-0087).
 *
 * @remarks
 * Owns: the name of every shortcut and the group that it is listed in.
 * Does not own: the keys (`shared/lib/keys`), or what no key does, such as a drag (`shortcuts-help.tsx`).
 * Runs in: Electron renderer.
 */
import { useTranslation } from 'react-i18next';
import type { Shortcut, WindowShortcut } from '@/shared/lib/index.ts';

export type GroupId = 'tools' | 'drawing' | 'editing' | 'shape' | 'map' | 'layers' | 'application';

export interface ShortcutWords {
  /** The titles of the groups, in the order that the keys are learnt. */
  readonly titles: Readonly<Record<GroupId, string>>;
  readonly words: Readonly<Record<Shortcut | WindowShortcut, readonly [GroupId, string]>>;
}

export function useShortcutWords(): ShortcutWords {
  const { t } = useTranslation('map-canvas');
  const titles = {
    tools: t('shortcuts.tools'),
    drawing: t('shortcuts.drawing'),
    editing: t('shortcuts.editing'),
    shape: t('shortcuts.shape'),
    map: t('shortcuts.map'),
    layers: t('shortcuts.layers'),
    application: t('shortcuts.application'),
  };
  // A shortcut without words and a group here is a type error, so that none is left out of the help.
  const words: ShortcutWords['words'] = {
    select: ['tools', t('shortcuts.select')],
    distance: ['tools', t('shortcuts.distance')],
    bearing: ['tools', t('shortcuts.bearing')],
    area: ['tools', t('shortcuts.area')],
    rings: ['tools', t('shortcuts.rings')],
    text: ['tools', t('shortcuts.text')],
    draw: ['tools', t('shortcuts.draw')],
    freehand: ['tools', t('shortcuts.freehand')],
    marker: ['tools', t('shortcuts.marker')],
    sight: ['tools', t('shortcuts.sight')],
    profile: ['tools', t('shortcuts.profile')],
    view: ['tools', t('shortcuts.view')],
    finish: ['drawing', t('shortcuts.finish')],
    undoPoint: ['drawing', t('shortcuts.undoPoint')],
    cancel: ['drawing', t('shortcuts.cancel')],
    addLeg: ['drawing', t('shortcuts.addLeg')],
    curved: ['drawing', t('shortcuts.curved')],
    roads: ['drawing', t('shortcuts.roads')],
    undo: ['editing', t('shortcuts.undo')],
    redo: ['editing', t('shortcuts.redo')],
    duplicate: ['editing', t('shortcuts.duplicate')],
    group: ['editing', t('shortcuts.groupChosen')],
    hide: ['editing', t('shortcuts.hide')],
    showOnly: ['editing', t('shortcuts.showOnly')],
    showAll: ['editing', t('shortcuts.showAll')],
    addPoint: ['editing', t('shortcuts.insertPoint')],
    bend: ['editing', t('shortcuts.bend')],
    remove: ['editing', t('shortcuts.remove')],
    chooseAll: ['editing', t('shortcuts.chooseAll')],
    letGo: ['editing', t('shortcuts.letGo')],
    cut: ['editing', t('shortcuts.cut')],
    copy: ['editing', t('shortcuts.copy')],
    paste: ['editing', t('shortcuts.paste')],
    copyLook: ['editing', t('shortcuts.copyLook')],
    useLook: ['editing', t('shortcuts.useLook')],
    lock: ['editing', t('shortcuts.lock')],
    join: ['editing', t('shortcuts.join')],
    giveType: ['editing', t('shortcuts.giveType')],
    toFront: ['editing', t('shortcuts.toFront')],
    toBack: ['editing', t('shortcuts.toBack')],
    toLine: ['shape', t('shortcuts.toLine')],
    toArea: ['shape', t('shortcuts.toArea')],
    toCorridor: ['shape', t('shortcuts.toCorridor')],
    split: ['shape', t('shortcuts.split')],
    reverse: ['shape', t('shortcuts.reverse')],
    simplify: ['shape', t('shortcuts.simplify')],
    turn: ['shape', t('shortcuts.turn')],
    resize: ['shape', t('shortcuts.resize')],
    markAlong: ['shape', t('shortcuts.markAlong')],
    wholeMap: ['map', t('shortcuts.wholeMap')],
    relief: ['map', t('shortcuts.relief')],
    northUp: ['map', t('shortcuts.northUp')],
    tilt: ['map', t('shortcuts.tilt')],
    chosenWhole: ['map', t('shortcuts.chosenWhole')],
    heights: ['map', t('shortcuts.heights')],
    keepView: ['map', t('shortcuts.keepView')],
    goToView: ['map', t('shortcuts.goToView')],
    meaning: ['map', t('shortcuts.meaning')],
    display: ['map', t('shortcuts.display')],
    imageryLayer: ['layers', t('shortcuts.imagery')],
    hillshadeLayer: ['layers', t('shortcuts.hillshade')],
    contoursLayer: ['layers', t('shortcuts.contours')],
    landcoverLayer: ['layers', t('shortcuts.landcover')],
    slopesLayer: ['layers', t('shortcuts.slopes')],
    roadsLayer: ['layers', t('shortcuts.roadsLayer')],
    waterLayer: ['layers', t('shortcuts.water')],
    buildingsLayer: ['layers', t('shortcuts.buildings')],
    namesLayer: ['layers', t('shortcuts.placeNames')],
    gridLayer: ['layers', t('shortcuts.grid')],
    drawingsLayer: ['layers', t('shortcuts.drawingsLayer')],
    ringsLayer: ['layers', t('shortcuts.ringsLayer')],
    findDrawing: ['application', t('shortcuts.findDrawing')],
    drawingsPanel: ['application', t('shortcuts.drawingsPanel')],
    layersPanel: ['application', t('shortcuts.layersPanel')],
    packPanel: ['application', t('shortcuts.packPanel')],
    viewsPanel: ['application', t('shortcuts.viewsPanel')],
    sidePanel: ['application', t('shortcuts.sidePanel')],
    saveFile: ['application', t('shortcuts.saveFile')],
    projects: ['application', t('shortcuts.projects')],
    print: ['application', t('shortcuts.print')],
    studio: ['application', t('shortcuts.studio')],
    guide: ['application', t('shortcuts.guide')],
    help: ['application', t('shortcuts.help')],
    diagnostics: ['application', t('shortcuts.diagnostics')],
    overlay: ['application', t('shortcuts.overlay')],
    find: ['application', t('shortcuts.find')],
    saveVersion: ['application', t('shortcuts.saveVersion')],
    newProject: ['application', t('shortcuts.newProject')],
    openPack: ['application', t('shortcuts.openPack')],
    newPack: ['application', t('shortcuts.newPack')],
    export: ['application', t('shortcuts.export')],
    bringIn: ['application', t('shortcuts.bringIn')],
    projectDetails: ['application', t('shortcuts.projectDetails')],
    versions: ['application', t('shortcuts.versions')],
    picture: ['application', t('shortcuts.picture')],
    betterHeights: ['application', t('shortcuts.betterHeights')],
    joinPacks: ['application', t('shortcuts.joinPacks')],
    mapSheet: ['application', t('shortcuts.mapSheet')],
  };
  return { titles, words };
}
